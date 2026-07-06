import { Router } from "express";
import {
  onboardVendor,
  getVendorProfile,
  getMyCycles,
  createCycle,
  updateCycle,
  deleteCycle,
  updateVendorLocation,
  getVendorBookings,
  getVendorEarnings,
  approveDevVendor,
} from "../controllers/vendorController";
import { authenticate } from "../middleware/auth";
import { requireApprovedVendor } from "../middleware/vendorAuth";

const router = Router();

// Apply general JWT Authentication to all vendor endpoints
router.use(authenticate);

// Profile and onboarding routes (accessible by unapproved/new vendors)
router.post("/onboard", onboardVendor);
router.get("/profile", getVendorProfile);
router.post("/approve-dev", approveDevVendor);

// Inventory, location, and analytics routes (requires APPROVED vendor role)
router.use(requireApprovedVendor);

router.get("/cycles", getMyCycles);
router.post("/cycles", createCycle);
router.put("/cycles/:id", updateCycle);
router.delete("/cycles/:id", deleteCycle);
router.post("/location", updateVendorLocation);
router.get("/bookings", getVendorBookings);
router.get("/earnings", getVendorEarnings);

export default router;
