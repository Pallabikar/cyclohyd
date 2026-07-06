import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Booking } from "../models/Booking";
import { Cycle } from "../models/Cycle";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";

/**
 * Creates a new bicycle booking. Atomically locks the cycle (status: booked)
 * using a MongoDB transaction to prevent race conditions or double bookings.
 */
export const createBooking = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required to create a booking.", 401));
  }

  const { cycleId, startTime, endTime } = req.body;

  if (!cycleId) {
    return next(new AppError("Cycle ID is required to create a booking.", 400));
  }

  const start = startTime ? new Date(startTime) : new Date();
  const end = endTime ? new Date(endTime) : new Date(Date.now() + 60 * 60 * 1000); // Default to 1 hour reservation

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    // 1. Atomically find and lock the available cycle
    const cycle = await Cycle.findOneAndUpdate(
      { _id: cycleId, status: "available" },
      { status: "booked" },
      { new: true, session }
    );

    if (!cycle) {
      throw new AppError("The requested cycle is no longer available.", 400);
    }

    // 2. Create the booking entry
    const booking = new Booking({
      customerId: userId,
      cycleId,
      startTime: start,
      endTime: end,
      startLocation: cycle.currentLocation,
      status: "requested",
      totalPrice: 0,
      paymentStatus: "pending",
    });

    await booking.save({ session });

    await session.commitTransaction();
    session.endSession();

    return sendSuccess(res, booking, 201);
  } catch (error: unknown) {
    const err = error as Error;
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    session.endSession();

    // Standalone Local MongoDB Fallback (handles instances not configured as a replica set)
    if (
      err.message &&
      (err.message.includes("transaction") || err.message.includes("replica set"))
    ) {
      const cycle = await Cycle.findOneAndUpdate(
        { _id: cycleId, status: "available" },
        { status: "booked" },
        { new: true }
      );

      if (!cycle) {
        return next(new AppError("The requested cycle is no longer available.", 400));
      }

      const booking = new Booking({
        customerId: userId,
        cycleId,
        startTime: start,
        endTime: end,
        startLocation: cycle.currentLocation,
        status: "requested",
        totalPrice: 0,
        paymentStatus: "pending",
      });

      await booking.save();
      return sendSuccess(res, booking, 201);
    }

    return next(error);
  }
});

/**
 * Customer confirms bicycle pickup and starts the ride.
 */
export const startBooking = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const { id } = req.params;

  const booking = await Booking.findOne({
    _id: id,
    customerId: userId,
    status: { $in: ["heading_to_pickup", "requested"] },
  });
  if (!booking) {
    return next(new AppError("Booking not found or not ready to start.", 404));
  }

  const cycle = await Cycle.findById(booking.cycleId);
  if (!cycle) {
    return next(new AppError("Associated cycle listing not found.", 404));
  }

  // Update ride to active
  booking.startTime = new Date();
  booking.startLocation = cycle.currentLocation;
  booking.status = "active";
  await booking.save();

  return sendSuccess(res, booking);
});

/**
 * Terminate the active ride, record drop-off location/coordinates, and compute pricing.
 */
export const endBooking = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const { id } = req.params;
  const { endLocation } = req.body; // Expected: { type: "Point", coordinates: [lng, lat] }

  if (!endLocation || !endLocation.coordinates || endLocation.coordinates.length !== 2) {
    return next(new AppError("A valid endLocation with [lng, lat] coordinates is required.", 400));
  }

  const booking = await Booking.findOne({ _id: id, customerId: userId, status: "active" });
  if (!booking) {
    return next(new AppError("Active rental booking not found.", 404));
  }

  const cycle = await Cycle.findById(booking.cycleId);
  if (!cycle) {
    return next(new AppError("Associated cycle listing not found.", 404));
  }

  const endTime = new Date();
  const startTime = booking.startTime || new Date();
  const durationMs = endTime.getTime() - startTime.getTime();
  const durationHours = Math.max(1, Math.ceil(durationMs / (1000 * 60 * 60)));

  // Calculate pricing based on duration (if over 8h, apply daily rates)
  let totalPrice = 0;
  if (durationHours > 8) {
    const days = Math.ceil(durationHours / 24);
    totalPrice = days * cycle.dailyRate;
  } else {
    totalPrice = durationHours * cycle.hourlyRate;
  }

  // Update booking record
  booking.endTime = endTime;
  booking.endLocation = endLocation;
  booking.totalPrice = totalPrice;
  booking.status = "completed";
  booking.paymentStatus = "paid"; // Simulated checkout payment
  await booking.save();

  // Make cycle available again and update its location to the drop-off coordinates
  cycle.status = "available";
  cycle.currentLocation = endLocation;
  await cycle.save();

  return sendSuccess(res, booking);
});

/**
 * Cancels a booking within a free cancellation window (5 minutes of creation).
 */
export const cancelBooking = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const { id } = req.params;

  const booking = await Booking.findOne({ _id: id, customerId: userId });
  if (!booking) {
    return next(new AppError("Booking not found.", 404));
  }

  if (booking.status !== "requested" && booking.status !== "active") {
    return next(new AppError("This booking cannot be cancelled in its current state.", 400));
  }

  // Enforce 5-minute free cancellation window
  const elapsedMins = (Date.now() - booking.createdAt.getTime()) / (1000 * 60);
  if (elapsedMins > 5) {
    return next(
      new AppError(
        "Cancellation window expired (free cancellation is only permitted within 5 minutes of booking).",
        400
      )
    );
  }

  // Cancel booking
  booking.status = "cancelled";
  await booking.save();

  // Release cycle
  await Cycle.findByIdAndUpdate(booking.cycleId, { status: "available" });

  return sendSuccess(res, { message: "Booking cancelled successfully.", booking });
});

/**
 * Retrieves the current customer's booking history.
 */
export const getMyBookings = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const bookings = await Booking.find({ customerId: userId })
    .populate({
      path: "cycleId",
      populate: {
        path: "vendor",
        select: "businessName",
      },
    })
    .sort({ createdAt: -1 });

  return sendSuccess(res, bookings);
});
