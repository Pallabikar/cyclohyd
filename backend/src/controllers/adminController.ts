import { Request, Response, NextFunction } from "express";
import { User } from "../models/User";
import { Vendor } from "../models/Vendor";
import { Booking } from "../models/Booking";
import { Cycle } from "../models/Cycle";
import { ServiceZone } from "../models/ServiceZone";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";
import mongoose from "mongoose";

/**
 * Lists all registered vendors with their user profile details.
 */
export const getVendors = wrapAsync(async (_req: Request, res: Response, _next: NextFunction) => {
  const vendors = await Vendor.find().populate("user", "name email phone isVerified");
  return sendSuccess(res, vendors);
});

/**
 * Approves or Rejects a vendor registration profile.
 */
export const updateVendorApproval = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const { approvalStatus } = req.body;

    if (!["approved", "rejected"].includes(approvalStatus)) {
      return next(new AppError("Invalid approval status. Must be approved or rejected.", 400));
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError("Invalid vendor ID format.", 400));
    }

    const vendor = await Vendor.findById(id);
    if (!vendor) {
      return next(new AppError("Vendor profile not found.", 404));
    }

    vendor.approvalStatus = approvalStatus;
    await vendor.save();

    return sendSuccess(res, vendor);
  }
);

/**
 * Lists all users in the system (excluding admins).
 * Supports search filters matching user names or emails.
 */
export const getUsers = wrapAsync(async (req: Request, res: Response, _next: NextFunction) => {
  const query = req.query.query as string;

  let filter = {};
  if (query) {
    const regex = new RegExp(query, "i");
    filter = {
      $or: [{ name: regex }, { email: regex }],
      role: { $ne: "admin" },
    };
  } else {
    filter = { role: { $ne: "admin" } };
  }

  const users = await User.find(filter).select("-passwordHash").sort({ createdAt: -1 });
  return sendSuccess(res, users);
});

/**
 * Toggles a user's suspension status. Suspended users are locked out of API endpoints.
 */
export const toggleUserSuspension = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError("Invalid user ID format.", 400));
    }

    const user = await User.findById(id);
    if (!user) {
      return next(new AppError("User account not found.", 404));
    }

    if (user.role === "admin") {
      return next(new AppError("Forbidden: Administrative accounts cannot be suspended.", 400));
    }

    user.isSuspended = !user.isSuspended;
    await user.save();

    return sendSuccess(res, user);
  }
);

/**
 * Retrieves all bookings logs in the system, filterable by status, vendor or date.
 */
export const getBookings = wrapAsync(async (req: Request, res: Response, _next: NextFunction) => {
  const { status, vendorId, date } = req.query;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: any = {};
  if (status) filter.status = status;

  if (date) {
    const searchDate = new Date(date as string);
    const startOfDay = new Date(searchDate.setHours(0, 0, 0, 0));
    const endOfDay = new Date(searchDate.setHours(23, 59, 59, 999));
    filter.createdAt = { $gte: startOfDay, $lte: endOfDay };
  }

  if (vendorId) {
    const cycles = await Cycle.find({ vendor: vendorId }).select("_id");
    const cycleIds = cycles.map((c) => c._id);
    filter.cycleId = { $in: cycleIds };
  }

  const bookings = await Booking.find(filter)
    .populate("customerId", "name email phone")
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

/**
 * Service Zone CRUD: Create
 */
export const createServiceZone = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { name, zone, isActive } = req.body;

    if (!name || !zone || zone.type !== "Polygon") {
      return next(new AppError("Name and GeoJSON Polygon boundaries are required.", 400));
    }

    const newZone = new ServiceZone({ name, zone, isActive: isActive ?? true });
    await newZone.save();

    return sendSuccess(res, newZone, 201);
  }
);

/**
 * Service Zone CRUD: List
 */
export const getServiceZones = wrapAsync(
  async (_req: Request, res: Response, _next: NextFunction) => {
    const zones = await ServiceZone.find().sort({ createdAt: -1 });
    return sendSuccess(res, zones);
  }
);

/**
 * Service Zone CRUD: Update
 */
export const updateServiceZone = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const { name, zone, isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError("Invalid zone ID format.", 400));
    }

    const serviceZone = await ServiceZone.findById(id);
    if (!serviceZone) {
      return next(new AppError("ServiceZone not found.", 404));
    }

    if (name !== undefined) serviceZone.name = name;
    if (zone !== undefined) serviceZone.zone = zone;
    if (isActive !== undefined) serviceZone.isActive = isActive;

    await serviceZone.save();
    return sendSuccess(res, serviceZone);
  }
);

/**
 * Service Zone CRUD: Delete
 */
export const deleteServiceZone = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError("Invalid zone ID format.", 400));
    }

    const zone = await ServiceZone.findByIdAndDelete(id);
    if (!zone) {
      return next(new AppError("ServiceZone not found.", 404));
    }

    return sendSuccess(res, { message: "Service zone deleted successfully." });
  }
);

/**
 * Computes platform analytics and revenue statistics.
 */
export const getAdminAnalytics = wrapAsync(
  async (_req: Request, res: Response, _next: NextFunction) => {
    const totalRides = await Booking.countDocuments({ status: "completed" });

    const revenueRes = await Booking.aggregate([
      { $match: { status: "completed" } },
      { $group: { _id: null, total: { $sum: "$totalPrice" } } },
    ]);
    const totalRevenue = revenueRes.length > 0 ? revenueRes[0].total : 0;

    const activeVendors = await Vendor.countDocuments({ approvalStatus: "approved" });
    const activeCycles = await Cycle.countDocuments({ status: "available" });

    // Group revenue for the last 6 months to plot trendlines
    const revenueTrend = await Booking.aggregate([
      { $match: { status: "completed" } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$endTime" } },
          revenue: { $sum: "$totalPrice" },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 6 },
    ]);

    const formattedTrend = revenueTrend.map((item) => ({
      label: item._id, // e.g. "2026-07"
      revenue: item.revenue,
    }));

    return sendSuccess(res, {
      totalRides,
      totalRevenue,
      activeVendors,
      activeCycles,
      revenueTrend: formattedTrend,
    });
  }
);
