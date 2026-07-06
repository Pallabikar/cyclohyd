import { Router } from "express";
import { z } from "zod";
import { getNearbyCycles, getCycleById } from "../controllers/cycleController";
import { validate } from "../middleware/validation";
import { nearbyCyclesLimiter } from "../middleware/rateLimit";

const router = Router();

const nearbyCyclesSchema = z.object({
  query: z.object({
    lat: z.coerce
      .number({
        required_error: "Latitude is required",
        invalid_type_error: "Latitude must be a valid number",
      })
      .min(-90, "Latitude must be between -90 and 90")
      .max(90, "Latitude must be between -90 and 90"),
    lng: z.coerce
      .number({
        required_error: "Longitude is required",
        invalid_type_error: "Longitude must be a valid number",
      })
      .min(-180, "Longitude must be between -180 and 180")
      .max(180, "Longitude must be between -180 and 180"),
    radius: z.coerce
      .number({
        invalid_type_error: "Radius must be a number",
      })
      .min(0, "Radius cannot be negative")
      .optional(),
    type: z.enum(["standard", "electric", "geared"]).optional(),
  }),
});

router.get("/nearby", nearbyCyclesLimiter, validate(nearbyCyclesSchema), getNearbyCycles);
router.get("/:id", getCycleById);

export default router;
