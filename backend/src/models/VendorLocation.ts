import { Schema, model, Document, Types } from "mongoose";
import { IPoint, PointSchema } from "./Cycle";

export interface IOperatingHours {
  open: string; // e.g. "08:00"
  close: string; // e.g. "20:00"
}

export interface IVendorLocation extends Document {
  vendor: Types.ObjectId;
  location: IPoint;
  address: string;
  operatingHours: IOperatingHours;
  acceptsReturns: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VendorLocationSchema = new Schema<IVendorLocation>(
  {
    vendor: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: [true, "Vendor reference is required"],
      unique: true,
    },
    location: {
      type: PointSchema,
      required: [true, "Vendor location is required"],
    },
    address: {
      type: String,
      required: [true, "Address description is required"],
      trim: true,
    },
    operatingHours: {
      open: {
        type: String,
        required: [true, "Opening hour is required"],
        match: [/^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/, "Please fill a valid opening time (HH:MM)"],
      },
      close: {
        type: String,
        required: [true, "Closing hour is required"],
        match: [/^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/, "Please fill a valid closing time (HH:MM)"],
      },
    },
    acceptsReturns: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Add 2dsphere index on location for geographical search queries
VendorLocationSchema.index({ location: "2dsphere" });

export const VendorLocation = model<IVendorLocation>("VendorLocation", VendorLocationSchema);
