import { Schema, model, Document, Model } from "mongoose";

export interface IPolygon {
  type: "Polygon";
  coordinates: [number, number][][]; // array of rings (array of [longitude, latitude] coordinates)
}

export interface IServiceZone extends Document {
  name: string;
  zone: IPolygon;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PolygonSchema = new Schema<IPolygon>(
  {
    type: {
      type: String,
      enum: ["Polygon"],
      required: true,
      default: "Polygon",
    },
    coordinates: {
      type: [[[Number]]], // array of arrays of [longitude, latitude]
      required: true,
      validate: {
        validator: (coords: number[][][]) => {
          // Polygon coordinates must form a closed loop (first and last coordinate in each ring must be equal)
          if (!coords || coords.length === 0) return false;
          for (const ring of coords) {
            if (ring.length < 4) return false; // At least 4 points (3 vertices + 1 duplicate to close)
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) return false;
          }
          return true;
        },
        message: "Polygon coordinates must be closed loops (first and last coordinate must match).",
      },
    },
  },
  { _id: false }
);

const ServiceZoneSchema = new Schema<IServiceZone>(
  {
    name: {
      type: String,
      required: [true, "Service zone name is required"],
      unique: true,
      trim: true,
    },
    zone: {
      type: PolygonSchema,
      required: [true, "Service zone polygon coordinates are required"],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export interface IServiceZoneModel extends Model<IServiceZone> {
  $geoIntersects(longitude: number, latitude: number): Promise<boolean>;
}

// Add 2dsphere index on the zone polygon for spatial searches
ServiceZoneSchema.index({ zone: "2dsphere" });

ServiceZoneSchema.statics.$geoIntersects = async function(
  longitude: number,
  latitude: number
): Promise<boolean> {
  const zone = await this.findOne({
    zone: {
      $geoIntersects: {
        $geometry: {
          type: "Point",
          coordinates: [longitude, latitude],
        },
      },
    },
    isActive: true,
  });
  return !!zone;
};

export const ServiceZone = model<IServiceZone, IServiceZoneModel>("ServiceZone", ServiceZoneSchema);
