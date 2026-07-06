import { Router } from "express";
import {
  createBooking,
  startBooking,
  endBooking,
  cancelBooking,
  getMyBookings,
} from "../controllers/bookingController";
import { authenticate } from "../middleware/auth";

const router = Router();

// Require user authentication for all bookings endpoints
router.use(authenticate);

router.post("/", createBooking);
router.get("/my", getMyBookings);
router.patch("/:id/start", startBooking);
router.patch("/:id/end", endBooking);
router.post("/:id/cancel", cancelBooking);

export default router;
