import jwt from "jsonwebtoken";
import { env } from "../config/env";

export interface ITokenPayload {
  id: string;
  role: string;
}

/**
 * Generates a short-lived access token (15 minutes)
 */
export const generateAccessToken = (payload: ITokenPayload): string => {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: "15m",
  });
};

/**
 * Generates a long-lived refresh token (7 days)
 */
export const generateRefreshToken = (payload: { id: string }): string => {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: "7d",
  });
};

/**
 * Verifies the access token and returns the decoded payload
 */
export const verifyAccessToken = (token: string): ITokenPayload => {
  return jwt.verify(token, env.JWT_SECRET) as ITokenPayload;
};

/**
 * Verifies the refresh token and returns the decoded payload
 */
export const verifyRefreshToken = (token: string): { id: string } => {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as { id: string };
};
