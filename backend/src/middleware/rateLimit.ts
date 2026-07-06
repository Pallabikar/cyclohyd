import rateLimit from "express-rate-limit";
import { Request, Response, NextFunction } from "express";
import { AppError } from "./errorHandler";

/**
 * Stricter rate limiter for location geocoding queries
 * Allow up to 30 requests per minute per IP.
 */
export const locationGeocodeLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError("Too many location geocoding requests, please try again later.", 429));
  },
});

/**
 * Stricter rate limiter for nearby cycle search queries
 * Allow up to 30 requests per minute per IP.
 */
export const nearbyCyclesLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError("Too many nearby cycle queries, please try again later.", 429));
  },
});
