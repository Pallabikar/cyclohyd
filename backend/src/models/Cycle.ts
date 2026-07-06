import { Schema, model, Document, Types } from "mongoose";

export interface IPoint {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

export interface ICycle extends Document {
  vendor: Types.ObjectId;
  type: "standard" | "electric" | "geared";
  brand: string;
  hourlyRate: number;
  dailyRate: number;
  status: "available" | "booked" | "maintenance";
  currentLocation: IPoint;
  photos: string[];
  createdAt: Date;
  updatedAt: Date;
}

export const PointSchema = new Schema<IPoint>(
  {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
      default: "Point",
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      validate: {
        validator: (coord: [number, number]) => {
          return (
            coord.length === 2 &&
            coord[0] >= -180 &&
            coord[0] <= 180 && // longitude validation
            coord[1] >= -90 &&
            coord[1] <= 90 // latitude validation
          );
        },
        message: "Coordinates must be a valid [longitude, latitude] pair.",
      },
    },
  },
  { _id: false }
);

const CycleSchema = new Schema<ICycle>(
  {
    vendor: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: [true, "Vendor reference is required"],
    },
    brand: {
      type: String,
      default: "Hero",
    },
    type: {
      type: String,
      enum: {
        values: ["standard", "electric", "geared"],
        message: "{VALUE} is not a valid cycle type",
      },
      required: [true, "Cycle type is required"],
    },
    hourlyRate: {
      type: Number,
      required: [true, "Hourly rate is required"],
      min: [0, "Hourly rate cannot be negative"],
    },
    dailyRate: {
      type: Number,
      required: [true, "Daily rate is required"],
      min: [0, "Daily rate cannot be negative"],
    },
    status: {
      type: String,
      enum: {
        values: ["available", "booked", "maintenance"],
        message: "{VALUE} is not a valid cycle status",
      },
      default: "available",
    },
    currentLocation: {
      type: PointSchema,
      required: [true, "Current location is required"],
    },
    photos: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Add 2dsphere index on currentLocation for geospatial queries
CycleSchema.index({ currentLocation: "2dsphere" });

export const Cycle = model<ICycle>("Cycle", CycleSchema);
