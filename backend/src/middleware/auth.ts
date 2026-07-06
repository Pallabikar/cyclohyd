/* eslint-disable @typescript-eslint/no-namespace */
import { Request, Response, NextFunction } from "express";
import { AppError } from "./errorHandler";
import { verifyAccessToken } from "../utils/jwt";

import { User } from "../models/User";

// Extend the Express Request type using declaration merging
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: "customer" | "vendor" | "admin";
      };
      vendor?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    }
  }
}

/**
 * Middleware to authenticate requests using JWT access tokens.
 * Extracts the Bearer token from the Authorization header.
 */
export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next(new AppError("Authentication required. Please provide a Bearer token.", 401));
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      return next(new AppError("Access token is missing.", 401));
    }

    const decoded = verifyAccessToken(token);

    // Verify user is not suspended
    const user = await User.findById(decoded.id).select("isSuspended");
    if (!user || user.isSuspended) {
      return next(new AppError("Your account has been suspended or no longer exists.", 403));
    }

    req.user = {
      id: decoded.id,
      role: decoded.role as "customer" | "vendor" | "admin",
    };

    next();
  } catch (error) {
    return next(new AppError("Invalid or expired access token.", 401));
  }
};

/**
 * Middleware to authorize requests based on user roles.
 * Restricts access to users matching the specified roles.
 */
export const authorize = (...roles: ("customer" | "vendor" | "admin")[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError("User not authenticated.", 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError("Forbidden: You do not have access to this resource.", 403));
    }

    next();
  };
};
