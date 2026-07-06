import { Router } from "express";
import { z } from "zod";
import { searchLocation, geocodeLocation } from "../controllers/locationController";
import { validate } from "../middleware/validation";
import { locationGeocodeLimiter } from "../middleware/rateLimit";

const router = Router();

const geocodeSchema = z.object({
  query: z.object({
    query: z.string().min(1, "Query string is required"),
  }),
});

router.get("/search", searchLocation);
router.get("/geocode", locationGeocodeLimiter, validate(geocodeSchema), geocodeLocation);

export default router;
