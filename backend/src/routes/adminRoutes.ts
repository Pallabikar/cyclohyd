import { Router } from "express";
import {
  getVendors,
  updateVendorApproval,
  getUsers,
  toggleUserSuspension,
  getBookings,
  createServiceZone,
  getServiceZones,
  updateServiceZone,
  deleteServiceZone,
  getAdminAnalytics,
} from "../controllers/adminController";
import { authenticate, authorize } from "../middleware/auth";

const router = Router();

// Secure all admin routes with JWT Auth and role-level Admin filters
router.use(authenticate, authorize("admin"));

router.get("/vendors", getVendors);
router.patch("/vendors/:id", updateVendorApproval);

router.get("/users", getUsers);
router.patch("/users/:id/suspend", toggleUserSuspension);

router.get("/bookings", getBookings);

router.post("/service-zones", createServiceZone);
router.get("/service-zones", getServiceZones);
router.put("/service-zones/:id", updateServiceZone);
router.delete("/service-zones/:id", deleteServiceZone);

router.get("/analytics", getAdminAnalytics);

export default router;
