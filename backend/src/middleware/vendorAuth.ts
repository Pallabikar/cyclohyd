import { Request, Response, NextFunction } from "express";
import { Vendor } from "../models/Vendor";
import { AppError, wrapAsync } from "./errorHandler";

/**
 * Middleware to fetch and bind the authenticated user's vendor profile.
 */
export const loadVendor = wrapAsync(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) {
    return next(new AppError("Authentication required.", 401));
  }

  if (req.user.role !== "vendor") {
    return next(new AppError("Forbidden: Vendor access required.", 403));
  }

  const vendor = await Vendor.findOne({ user: req.user.id });
  if (vendor) {
    req.vendor = vendor;
  }

  next();
});

/**
 * Middleware to restrict route access exclusively to vendors who have completed onboarding
 * and have been approved by the administrative team.
 */
export const requireApprovedVendor = wrapAsync(
  async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError("Authentication required.", 401));
    }

    if (req.user.role !== "vendor") {
      return next(new AppError("Forbidden: Vendor access required.", 403));
    }

    const vendor = await Vendor.findOne({ user: req.user.id });
    if (!vendor) {
      return next(
        new AppError(
          "Onboarding required: Please submit business registration and KYC documents.",
          403
        )
      );
    }

    if (vendor.approvalStatus !== "approved") {
      return next(
        new AppError("Forbidden: Your vendor account is pending administrator approval.", 403)
      );
    }

    req.vendor = vendor;
    next();
  }
);
