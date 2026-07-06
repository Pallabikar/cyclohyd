import { Schema, model, Document, Types } from "mongoose";
import { IPoint, PointSchema } from "./Cycle";

export interface IBooking extends Document {
  customerId: Types.ObjectId;
  cycleId: Types.ObjectId;
  startTime: Date;
  endTime: Date;
  startLocation: IPoint;
  endLocation?: IPoint;
  status: "requested" | "heading_to_pickup" | "active" | "completed" | "cancelled";
  totalPrice: number;
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
  createdAt: Date;
  updatedAt: Date;
}

const BookingSchema = new Schema<IBooking>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Customer reference is required"],
    },
    cycleId: {
      type: Schema.Types.ObjectId,
      ref: "Cycle",
      required: [true, "Cycle reference is required"],
    },
    startTime: {
      type: Date,
      required: [true, "Start time is required"],
    },
    endTime: {
      type: Date,
      required: [true, "End time is required"],
      validate: {
        validator: function (this: IBooking, val: Date) {
          return val > this.startTime;
        },
        message: "End time must be after start time",
      },
    },
    startLocation: {
      type: PointSchema,
      required: [true, "Start location is required"],
    },
    endLocation: {
      type: PointSchema,
      required: false,
    },
    status: {
      type: String,
      enum: {
        values: ["requested", "heading_to_pickup", "active", "completed", "cancelled"],
        message: "{VALUE} is not a valid booking status",
      },
      default: "requested",
    },
    totalPrice: {
      type: Number,
      required: [true, "Total price is required"],
      min: [0, "Total price cannot be negative"],
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ["pending", "paid", "failed", "refunded"],
        message: "{VALUE} is not a valid payment status",
      },
      default: "pending",
    },
  },
  {
    timestamps: true,
  }
);

// Add 2dsphere indexes for booking locations
BookingSchema.index({ startLocation: "2dsphere" });
BookingSchema.index({ endLocation: "2dsphere" });

export const Booking = model<IBooking>("Booking", BookingSchema);
