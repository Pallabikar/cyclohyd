import express, { Express, Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { AppError, errorHandler } from "./middleware/errorHandler";
import "./models";
import authRoutes from "./routes/authRoutes";
import cycleRoutes from "./routes/cycleRoutes";
import locationRoutes from "./routes/locationRoutes";
import bookingRoutes from "./routes/bookingRoutes";
import vendorRoutes from "./routes/vendorRoutes";
import adminRoutes from "./routes/adminRoutes";
import paymentRoutes from "./routes/paymentRoutes";
import hubRoutes from "./routes/hubRoutes";

const app: Express = express();

// 1. Security Headers
app.use(helmet());

// 2. CORS configuration (restricted to the frontend origin from env)
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  })
);

// 3. Cookie Parser
app.use(cookieParser());

// 4. Response Compression
app.use(compression());

// 4. Request Logging (Morgan)
if (env.NODE_ENV === "production") {
  app.use(morgan("combined"));
} else {
  app.use(morgan("dev"));
}

// 5. Body Parsing Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 6. Rate Limiting
// Global limit for all API routes (e.g., 100 requests per 15 minutes)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError("Too many requests from this IP, please try again later.", 429));
  },
});

// Stricter limit on /api/auth/* endpoints (e.g., 15 requests per 15 minutes)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError("Too many authentication attempts, please try again later.", 429));
  },
});

// Apply rate limits
app.use("/api/", apiLimiter);
app.use("/api/auth/", authLimiter);

// Auth Routes
app.use("/api/auth", authRoutes);

// Cycle Routes
app.use("/api/cycles", cycleRoutes);

// Location Routes
app.use("/api/locations", locationRoutes);

// Booking Routes
app.use("/api/bookings", bookingRoutes);

// Vendor Routes
app.use("/api/vendor", vendorRoutes);

// Admin Routes
app.use("/api/admin", adminRoutes);

// Payment Routes
app.use("/api/payments", paymentRoutes);

// Hub Routes
app.use("/api/hubs", hubRoutes);

// 7. Health Check Endpoint
app.get("/api/health", (_req: Request, res: Response) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? "connected" : "disconnected";

  res.status(200).json({
    status: "ok",
    db: dbStatus,
    uptime: process.uptime(),
  });
});

// 8. Catch-all for undefined routes
app.all("*", (req: Request, _res: Response, next: NextFunction) => {
  next(new AppError(`Route ${req.originalUrl} not found`, 404));
});

// 9. Global Error Handling Middleware
app.use(errorHandler);

export default app;
