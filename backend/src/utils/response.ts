import { Response } from "express";

/**
 * Consistent success response helper.
 * Returns response in the format: { success: true, data }
 */
export const sendSuccess = <T>(res: Response, data: T, statusCode = 200): Response => {
  return res.status(statusCode).json({
    success: true,
    data,
  });
};
