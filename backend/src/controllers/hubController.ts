import { Request, Response, NextFunction } from "express";
import { VendorLocation } from "../models/VendorLocation";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";

/**
 * Returns nearest vendor hubs that accept cycle returns.
 */
export const getNearbyReturnHubs = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (isNaN(lat) || isNaN(lng)) {
      return next(new AppError("Latitude and Longitude queries are required.", 400));
    }

    // Perform geoNear aggregation to retrieve nearest hubs accepting returns
    const hubs = await VendorLocation.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [lng, lat] },
          distanceField: "distanceInMeters",
          spherical: true,
          query: { acceptsReturns: { $ne: false } },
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
          vendorName: "$vendorDetail.businessName",
          location: "$location",
          address: 1,
          operatingHours: 1,
          distanceInMeters: 1,
        },
      },
      { $limit: 3 }, // Show the 2-3 nearest options
    ]);

    // Map distance measurements in kilometers
    const results = hubs.map((hub) => {
      const distanceKm = Number((hub.distanceInMeters / 1000).toFixed(2));
      return {
        id: hub._id,
        vendorName: hub.vendorName,
        location: hub.location,
        address: hub.address,
        operatingHours: hub.operatingHours,
        distanceInMeters: Math.round(hub.distanceInMeters),
        distanceKm,
      };
    });

    return sendSuccess(res, results);
  }
);
