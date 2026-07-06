import { Schema, model, Document, Types } from "mongoose";

export interface IPayment extends Document {
  bookingId: Types.ObjectId;
  amount: number;
  method: "upi" | "card" | "netbanking" | "wallet";
  razorpayOrderId: string;
  status: "pending" | "captured" | "failed" | "refunded";
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: [true, "Booking reference is required"],
      unique: true,
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    method: {
      type: String,
      enum: {
        values: ["upi", "card", "netbanking", "wallet"],
        message: "{VALUE} is not a valid payment method",
      },
      required: [true, "Payment method is required"],
    },
    razorpayOrderId: {
      type: String,
      required: [true, "Razorpay Order ID is required"],
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "captured", "failed", "refunded"],
        message: "{VALUE} is not a valid payment status",
      },
      default: "pending",
    },
  },
  {
    timestamps: true,
  }
);

export const Payment = model<IPayment>("Payment", PaymentSchema);
