import { Request, Response, NextFunction } from "express";
import { Cycle } from "../models/Cycle";
import { ServiceZone } from "../models/ServiceZone";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";
import mongoose from "mongoose";

/**
 * Returns available rental cycles within a live geographical radius,
 * sorted by nearest distance. Coordinates must reside inside the Hyderabad ServiceZone.
 */
export const getNearbyCycles = wrapAsync(
  async (req: Request, res: Response) => {
    // These will be parsed and coerced by Zod validation middleware
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radius = req.query.radius ? Number(req.query.radius) : 3; // Default 3km
    const type = req.query.type as string | undefined;

    // 1. Verify if coordinates reside inside our operational ServiceZones boundary
    const isServiceable = await ServiceZone.$geoIntersects(lng, lat);

    if (!isServiceable) {
      return res.status(200).json({
        success: true,
        data: [],
        message: "CycloHyd isn't available in this area yet",
      });
    }

    // 2. Perform geoNear aggregation to retrieve nearest available cycles
    const radiusInMeters = radius * 1000;
    const geoQuery: any = { status: "available" };
    if (type) {
      geoQuery.type = type;
    }

    const cycles = await Cycle.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [lng, lat] },
          distanceField: "distanceInMeters",
          maxDistance: radiusInMeters,
          spherical: true,
          query: geoQuery,
        },
      },
      {
        $lookup: {
          from: "vendors",
          localField: "vendor",
          foreignField: "_id",
          as: "vendorDetail",
        },
      },
      { $unwind: "$vendorDetail" },
      {
        $project: {
          _id: 1,
          type: 1,
          brand: { $ifNull: ["$brand", "Hero"] },
          hourlyRate: 1,
          dailyRate: 1,
          status: 1,
          currentLocation: 1,
          photos: 1,
          distanceInMeters: 1,
          vendorName: "$vendorDetail.businessName",
          vendorRating: { $literal: 4.5 }, // stub rating
        },
      },
    ]);

    // 3. Map distance measurements and travel times (12 mins per km for walking)
    const results = cycles.map((cycle) => {
      const distanceKm = Number((cycle.distanceInMeters / 1000).toFixed(2));
      const durationMins = Math.ceil(distanceKm * 12);
      return {
        id: cycle._id,
        type: cycle.type,
        brand: cycle.brand || "Hero",
        hourlyRate: cycle.hourlyRate,
        dailyRate: cycle.dailyRate,
        status: cycle.status,
        currentLocation: cycle.currentLocation,
        photos: cycle.photos,
        vendorName: cycle.vendorName,
        vendorRating: cycle.vendorRating,
        distanceInMeters: Math.round(cycle.distanceInMeters),
        distanceKm,
        durationMins,
      };
    });

    return sendSuccess(res, results);
  }
);

/**
 * Returns detailed specifications for a single cycle listing and vendor details.
 */
export const getCycleById = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid cycle ID format.", 400));
  }

  const cycle = await Cycle.findById(id).populate({
    path: "vendor",
    select: "businessName approvalStatus kycDocuments payoutDetails",
  });

  if (!cycle) {
    return next(new AppError("Cycle listing not found.", 404));
  }

  return sendSuccess(res, cycle);
});
