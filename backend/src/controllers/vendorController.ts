import { Request, Response, NextFunction } from "express";
import { User } from "../models/User";
import { Vendor } from "../models/Vendor";
import { Cycle } from "../models/Cycle";
import { VendorLocation } from "../models/VendorLocation";
import { Booking } from "../models/Booking";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";
import mongoose from "mongoose";

/**
 * Submits the vendor onboarding request. Creates the Vendor profile
 * with approvalStatus set to "pending".
 */
export const onboardVendor = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const existingVendor = await Vendor.findOne({ user: userId });
  if (existingVendor) {
    return next(new AppError("Vendor profile already exists for this account.", 400));
  }

  const { businessName, upiId, kycDocumentType, kycDocumentUrl } = req.body;

  if (!businessName || !upiId || !kycDocumentType || !kycDocumentUrl) {
    return next(new AppError("All onboarding profile parameters are required.", 400));
  }

  // 1. Create Vendor profile
  const vendor = new Vendor({
    user: userId,
    businessName,
    kycDocuments: {
      documentType: kycDocumentType,
      documentUrl: kycDocumentUrl,
      verified: false,
    },
    approvalStatus: "pending",
    payoutDetails: {
      upiId,
    },
  });
  await vendor.save();

  // 2. Initialize default vendor base location in Gachibowli
  const vendorLocation = new VendorLocation({
    vendor: vendor._id,
    location: {
      type: "Point",
      coordinates: [78.3489, 17.4401], // Gachibowli longitude, latitude
    },
    address: "Gachibowli, Hyderabad",
    operatingHours: {
      open: "08:00",
      close: "20:00",
    },
  });
  await vendorLocation.save();

  // 3. Update User role to vendor
  await User.findByIdAndUpdate(userId, { role: "vendor" });

  return sendSuccess(res, vendor, 201);
});

/**
 * Returns the active user's Vendor profile. Yields null if onboarding hasn't started.
 */
export const getVendorProfile = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.id;
    if (!userId) {
      return next(new AppError("Authentication required.", 401));
    }

    const vendor = await Vendor.findOne({ user: userId });
    const location = vendor ? await VendorLocation.findOne({ vendor: vendor._id }) : null;

    return sendSuccess(res, { vendor, location });
  }
);

/**
 * Retrieves the vendor's cycle inventory listings.
 */
export const getMyCycles = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const vendorId = req.vendor?._id;
  if (!vendorId) {
    return next(new AppError("Approved vendor profile required.", 403));
  }

  const cycles = await Cycle.find({ vendor: vendorId }).sort({ createdAt: -1 });
  return sendSuccess(res, cycles);
});

/**
 * Creates a new bicycle listing for this vendor.
 */
export const createCycle = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const vendorId = req.vendor?._id;
  if (!vendorId) {
    return next(new AppError("Approved vendor profile required.", 403));
  }

  const { type, brand, hourlyRate, dailyRate, photos } = req.body;

  if (!type || !hourlyRate || !dailyRate) {
    return next(new AppError("Cycle type, hourly rate, and daily rate are required.", 400));
  }

  // Find the vendor's pickup spot to assign as cycle's default coordinates
  const vendorLoc = await VendorLocation.findOne({ vendor: vendorId });
  const startCoordinates = vendorLoc?.location?.coordinates || [78.3489, 17.4401];

  // Assign Unsplash image stubs depending on cycle type if none uploaded
  const defaultImages = {
    standard:
      "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=500&auto=format&fit=crop",
    electric:
      "https://images.unsplash.com/photo-1571068316344-75bc76f77890?w=500&auto=format&fit=crop",
    geared:
      "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=500&auto=format&fit=crop",
  };

  const cyclePhotos =
    photos && photos.length > 0 ? photos : [defaultImages[type as keyof typeof defaultImages]];

  const defaultBrands = {
    standard: "Hero",
    electric: "Trek",
    geared: "Firefox"
  };
  const cycleBrand = brand || defaultBrands[type as keyof typeof defaultBrands] || "Hero";

  const cycle = new Cycle({
    vendor: vendorId,
    type,
    brand: cycleBrand,
    hourlyRate,
    dailyRate,
    status: "available",
    currentLocation: {
      type: "Point",
      coordinates: startCoordinates,
    },
    photos: cyclePhotos,
  });

  await cycle.save();
  return sendSuccess(res, cycle, 201);
});

/**
 * Updates a cycle listing.
 */
export const updateCycle = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const vendorId = req.vendor?._id;
  if (!vendorId) {
    return next(new AppError("Approved vendor profile required.", 403));
  }

  const { id } = req.params;
  const { hourlyRate, dailyRate, status, photos, brand } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid cycle ID format.", 400));
  }

  const cycle = await Cycle.findOne({ _id: id, vendor: vendorId });
  if (!cycle) {
    return next(new AppError("Cycle listing not found or not owned by you.", 404));
  }

  if (hourlyRate !== undefined) cycle.hourlyRate = hourlyRate;
  if (dailyRate !== undefined) cycle.dailyRate = dailyRate;
  if (status !== undefined) cycle.status = status;
  if (photos !== undefined) cycle.photos = photos;
  if (brand !== undefined) cycle.brand = brand;

  await cycle.save();
  return sendSuccess(res, cycle);
});

/**
 * Deletes a cycle listing.
 */
export const deleteCycle = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const vendorId = req.vendor?._id;
  if (!vendorId) {
    return next(new AppError("Approved vendor profile required.", 403));
  }

  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid cycle ID format.", 400));
  }

  const cycle = await Cycle.findOneAndDelete({ _id: id, vendor: vendorId });
  if (!cycle) {
    return next(new AppError("Cycle listing not found or not owned by you.", 404));
  }

  return sendSuccess(res, { message: "Cycle listing deleted successfully." });
});

/**
 * Updates the vendor's physical pickup location base on the map.
 */
export const updateVendorLocation = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const vendorId = req.vendor?._id;
    if (!vendorId) {
      return next(new AppError("Approved vendor profile required.", 403));
    }

    const { coordinates, address, operatingHours } = req.body;

    if (!coordinates || coordinates.length !== 2) {
      return next(new AppError("Location coordinates ([longitude, latitude]) are required.", 400));
    }

    let vendorLoc = await VendorLocation.findOne({ vendor: vendorId });
    if (!vendorLoc) {
      vendorLoc = new VendorLocation({
        vendor: vendorId,
        location: {
          type: "Point",
          coordinates,
        },
        address: address || "Gachibowli, Hyderabad",
        operatingHours: operatingHours || { open: "08:00", close: "20:00" },
      });
    } else {
      vendorLoc.location.coordinates = coordinates;
      if (address) vendorLoc.address = address;
      if (operatingHours) vendorLoc.operatingHours = operatingHours;
    }

    await vendorLoc.save();
    return sendSuccess(res, vendorLoc);
  }
);

/**
 * Retrieves booking logs for all cycles owned by the vendor.
 */
export const getVendorBookings = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const vendorId = req.vendor?._id;
    if (!vendorId) {
      return next(new AppError("Approved vendor profile required.", 403));
    }

    const cycles = await Cycle.find({ vendor: vendorId }).select("_id");
    const cycleIds = cycles.map((c) => c._id);

    const bookings = await Booking.find({ cycleId: { $in: cycleIds } })
      .populate("cycleId")
      .populate("customerId", "name email phone")
      .sort({ createdAt: -1 });

    return sendSuccess(res, bookings);
  }
);

/**
 * Aggregates earnings for the vendor.
 * Yields daily (7 days), weekly (4 weeks), and monthly (6 months) revenue totals.
 */
export const getVendorEarnings = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const vendorId = req.vendor?._id;
    if (!vendorId) {
      return next(new AppError("Approved vendor profile required.", 403));
    }

    const cycles = await Cycle.find({ vendor: vendorId }).select("_id");
    const cycleIds = cycles.map((c) => c._id);

    const bookings = await Booking.find({
      cycleId: { $in: cycleIds },
      status: "completed",
    }).sort({ endTime: 1 });

    const today = new Date();

    // 1. Setup daily maps (7 days)
    const dailyEarningsMap: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      dailyEarningsMap[dateStr] = 0;
    }

    // 2. Setup weekly maps (4 weeks)
    const weeklyEarningsMap: Record<string, number> = {
      "Week 1": 0,
      "Week 2": 0,
      "Week 3": 0,
      "Week 4": 0,
    };

    // 3. Setup monthly maps (6 months)
    const monthlyEarningsMap: Record<string, number> = {};
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(today);
      d.setMonth(today.getMonth() - i);
      const label = `${monthNames[d.getMonth()]} ${d.getFullYear().toString().slice(-2)}`;
      monthlyEarningsMap[label] = 0;
    }

    bookings.forEach((booking) => {
      if (!booking.endTime) return;
      const price = booking.totalPrice || 0;
      const endTime = new Date(booking.endTime);
      const dateStr = endTime.toISOString().split("T")[0];

      // Map daily
      if (dateStr in dailyEarningsMap) {
        dailyEarningsMap[dateStr] += price;
      }

      // Map weekly (determine offset in past 28 days)
      const diffTime = today.getTime() - endTime.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      if (diffDays >= 0 && diffDays < 7) {
        weeklyEarningsMap["Week 4"] += price;
      } else if (diffDays >= 7 && diffDays < 14) {
        weeklyEarningsMap["Week 3"] += price;
      } else if (diffDays >= 14 && diffDays < 21) {
        weeklyEarningsMap["Week 2"] += price;
      } else if (diffDays >= 21 && diffDays < 28) {
        weeklyEarningsMap["Week 1"] += price;
      }

      // Map monthly
      const label = `${monthNames[endTime.getMonth()]} ${endTime.getFullYear().toString().slice(-2)}`;
      if (label in monthlyEarningsMap) {
        monthlyEarningsMap[label] += price;
      }
    });

    const daily = Object.keys(dailyEarningsMap).map((date) => ({
      label: date.slice(5), // e.g. "07-03"
      earnings: dailyEarningsMap[date],
    }));

    const weekly = Object.keys(weeklyEarningsMap).map((week) => ({
      label: week,
      earnings: weeklyEarningsMap[week],
    }));

    const monthly = Object.keys(monthlyEarningsMap).map((month) => ({
      label: month,
      earnings: monthlyEarningsMap[month],
    }));

    return sendSuccess(res, { daily, weekly, monthly });
  }
);

/**
 * Developer quick-approval endpoint (dev utility to bypass admin approvals).
 */
export const approveDevVendor = wrapAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.id;
    if (!userId) {
      return next(new AppError("Authentication required.", 401));
    }

    const vendor = await Vendor.findOneAndUpdate(
      { user: userId },
      { approvalStatus: "approved" },
      { new: true }
    );

    if (!vendor) {
      return next(new AppError("Vendor profile not found for this account.", 404));
    }

    return sendSuccess(res, vendor);
  }
);
