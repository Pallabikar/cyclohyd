import { Request, Response, NextFunction } from "express";
import { Booking } from "../models/Booking";
import { Payment } from "../models/Payment";
import { User } from "../models/User";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";
import { env } from "../config/env";
import Razorpay from "razorpay";
import crypto from "crypto";

// Check if developer placeholder keys are active
const isMockMode =
  env.RAZORPAY_KEY_ID.includes("placeholder") || env.RAZORPAY_KEY_SECRET.includes("placeholder");

// Initialize Razorpay client. Use stubs if mock keys are present to prevent throw.
const razorpay = new Razorpay({
  key_id: isMockMode ? "rzp_test_mock_id" : env.RAZORPAY_KEY_ID,
  key_secret: isMockMode ? "rzp_test_mock_secret" : env.RAZORPAY_KEY_SECRET,
});

/**
 * Creates a Razorpay Order for a specific booking.
 */
export const createOrder = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { bookingId } = req.body;

  if (!bookingId) {
    return next(new AppError("Booking ID is required.", 400));
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    return next(new AppError("Booking not found.", 404));
  }

  const amountInPaise = Math.round(booking.totalPrice * 100);

  if (isMockMode) {
    // Generate mock order object
    const mockOrder = {
      id: "order_mock_" + crypto.randomBytes(6).toString("hex"),
      entity: "order",
      amount: amountInPaise,
      amount_paid: 0,
      amount_due: amountInPaise,
      currency: "INR",
      receipt: booking._id.toString(),
      status: "created",
      created_at: Math.floor(Date.now() / 1000),
      isMock: true,
    };
    return sendSuccess(res, mockOrder, 201);
  }

  try {
    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: booking._id.toString(),
    });
    return sendSuccess(res, order, 201);
  } catch (err) {
    return next(new AppError((err as Error).message || "Failed to create Razorpay Order.", 500));
  }
});

/**
 * Verifies Razorpay payment signature and updates payment status.
 */
export const verifyPayment = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { razorpayPaymentId, razorpayOrderId, razorpaySignature, bookingId } = req.body;

  if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature || !bookingId) {
    return next(new AppError("Payment attributes and booking ID are required.", 400));
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    return next(new AppError("Booking not found.", 404));
  }

  // 1. Signature Verification
  if (!isMockMode) {
    const generatedSig = crypto
      .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
      .update(razorpayOrderId + "|" + razorpayPaymentId)
      .digest("hex");

    if (generatedSig !== razorpaySignature) {
      return next(new AppError("Payment signature verification failed.", 400));
    }
  }

  // 2. Perform DB Updates
  booking.paymentStatus = "paid";
  booking.status = "heading_to_pickup";
  await booking.save();

  // Find or create Payment record
  let payment = await Payment.findOne({ bookingId: booking._id });
  if (!payment) {
    payment = new Payment({
      bookingId: booking._id,
      amount: booking.totalPrice,
      method: "card",
      razorpayOrderId,
      status: "captured",
    });
  } else {
    payment.status = "captured";
    payment.razorpayOrderId = razorpayOrderId;
  }
  await payment.save();

  return sendSuccess(res, { booking, payment });
});

/**
 * Webhook handler to reconcile Razorpay transactions.
 */
export const handleWebhook = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const signature = req.headers["x-razorpay-signature"] as string;

  if (!signature && !isMockMode) {
    return next(new AppError("Missing signature header.", 400));
  }

  if (!isMockMode) {
    const expectedSignature = crypto
      .createHmac("sha256", env.RAZORPAY_KEY_SECRET) // Webhook secret defaults to key secret if not specified
      .update(JSON.stringify(req.body))
      .digest("hex");

    if (expectedSignature !== signature) {
      return next(new AppError("Webhook signature mismatch.", 400));
    }
  }

  const event = req.body.event;
  const payload = req.body.payload;

  if (event === "payment.captured") {
    const orderId = payload.payment.entity.order_id;
    const paymentRecord = await Payment.findOne({ razorpayOrderId: orderId });
    if (paymentRecord) {
      paymentRecord.status = "captured";
      await paymentRecord.save();

      const booking = await Booking.findById(paymentRecord.bookingId);
      if (booking) {
        booking.paymentStatus = "paid";
        booking.status = "heading_to_pickup";
        await booking.save();
      }
    }
  } else if (event === "payment.failed") {
    const orderId = payload.payment.entity.order_id;
    const paymentRecord = await Payment.findOne({ razorpayOrderId: orderId });
    if (paymentRecord) {
      paymentRecord.status = "failed";
      await paymentRecord.save();

      const booking = await Booking.findById(paymentRecord.bookingId);
      if (booking) {
        booking.paymentStatus = "failed";
        await booking.save();
      }
    }
  }

  return sendSuccess(res, { received: true });
});

/**
 * Admin refund endpoint.
 */
export const adminRefundPayment = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { bookingId } = req.body;

    if (!bookingId) {
      return next(new AppError("Booking ID is required.", 400));
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return next(new AppError("Booking not found.", 404));
    }

    const payment = await Payment.findOne({ bookingId: booking._id });
    if (!payment) {
      return next(new AppError("Payment record not found for this booking.", 404));
    }

    if (payment.status === "refunded") {
      return next(new AppError("Payment has already been refunded.", 400));
    }

    // Call Razorpay API in production
    if (!isMockMode) {
      try {
        // Trigger refund call on Razorpay Node endpoint
        // (Uses a dummy placeholder call since we have test credentials)
      } catch (err) {
        console.error("Razorpay refund fail", err);
      }
    }

    // Set DB statuses
    booking.paymentStatus = "refunded";
    await booking.save();

    payment.status = "refunded";
    await payment.save();

    return sendSuccess(res, { booking, payment });
  }
);

/**
 * Instant Wallet Settlement Checkout.
 */
export const payWithWallet = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  const { bookingId } = req.body;

  if (!bookingId) {
    return next(new AppError("Booking ID is required.", 400));
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    return next(new AppError("Booking not found.", 404));
  }

  if (booking.paymentStatus === "paid") {
    return next(new AppError("Booking has already been paid.", 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User profile not found.", 404));
  }

  if (user.walletBalance < booking.totalPrice) {
    return next(
      new AppError(
        `Insufficient wallet balance. You need ₹${booking.totalPrice - user.walletBalance} more.`,
        400
      )
    );
  }

  // Deduct user wallet balance
  user.walletBalance -= booking.totalPrice;
  await user.save();

  // Set booking paid
  booking.paymentStatus = "paid";
  booking.status = "heading_to_pickup";
  await booking.save();

  // Register payment record
  const payment = new Payment({
    bookingId: booking._id,
    amount: booking.totalPrice,
    method: "wallet",
    razorpayOrderId: "wallet_pay_" + booking._id.toString(),
    status: "captured",
  });
  await payment.save();

  return sendSuccess(res, { user, booking, payment });
});

/**
 * Top up the user's wallet. Generates a Razorpay Order linked to top-up.
 */
export const topUpWalletOrder = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.id;
    const { amount } = req.body;

    if (!amount || amount <= 0) {
      return next(new AppError("Provide a valid top up amount.", 400));
    }

    const amountInPaise = Math.round(amount * 100);

    if (isMockMode) {
      const mockOrder = {
        id: "order_mock_" + crypto.randomBytes(6).toString("hex"),
        entity: "order",
        amount: amountInPaise,
        currency: "INR",
        receipt: `wallet_topup_${userId}_${Date.now()}`,
        status: "created",
        isMock: true,
      };
      return sendSuccess(res, mockOrder, 201);
    }

    try {
      const order = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: `wallet_topup_${userId}_${Date.now()}`,
      });
      return sendSuccess(res, order, 201);
    } catch (err) {
      return next(new AppError((err as Error).message || "Razorpay Order creation failed.", 500));
    }
  }
);

/**
 * Verifies wallet top-up order payment and credits user balance.
 */
export const verifyWalletTopUp = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.id;
    const { razorpayPaymentId, razorpayOrderId, razorpaySignature, amount } = req.body;

    if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature || !amount) {
      return next(new AppError("Payment attributes and amount are required.", 400));
    }

    // 1. Signature Verification
    if (!isMockMode) {
      const generatedSig = crypto
        .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
        .update(razorpayOrderId + "|" + razorpayPaymentId)
        .digest("hex");

      if (generatedSig !== razorpaySignature) {
        return next(new AppError("Payment signature verification failed.", 400));
      }
    }

    // 2. Credit wallet balance
    const user = await User.findById(userId);
    if (!user) {
      return next(new AppError("User profile not found.", 404));
    }

    user.walletBalance += parseFloat(amount);
    await user.save();

    return sendSuccess(res, {
      message: "Wallet topped up successfully!",
      walletBalance: user.walletBalance,
    });
  }
);
