import { Request, Response, NextFunction } from "express";

/**
 * Custom application error class representing operational errors with specific status codes.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    // Restore prototype chain
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Helper utility to catch asynchronous errors in Express routes and pass them to the error handler.
 */
export const wrapAsync = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
};

/**
 * Global error-handling middleware.
 * Returns consistent JSON response: { success: false, message, statusCode }
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const errorHandler = (err: any, _req: Request, res: Response, _next: NextFunction): void => {
  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal server error";

  // Log full error stacks in development environment
  if (process.env.NODE_ENV === "development" || !err.isOperational) {
    console.error(`[Error Log]`, err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    statusCode,
  });
};
