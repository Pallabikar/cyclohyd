import { Request, Response, NextFunction } from "express";
import { User } from "../models/User";
import { AppError, wrapAsync } from "../middleware/errorHandler";
import { sendSuccess } from "../utils/response";
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from "../utils/jwt";
import { env } from "../config/env";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";

const oAuth2Client = new OAuth2Client(env.GOOGLE_CLIENT_ID);

/**
 * Mock function to stub SMS sending.
 * Logs the generated OTP directly to the console.
 */
const mockSendSMS = (phone: string, otp: string): void => {
  console.log(`\n======================================================`);
  console.log(`[SMS STUB] Sent OTP verification code [${otp}] to ${phone}`);
  console.log(`======================================================\n`);
};

/**
 * Register a new User (customer or vendor roles only).
 */
export const register = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { name, email, phone, password, role } = req.body;

  if (role === "admin") {
    return next(new AppError("Admin accounts cannot be self-registered.", 403));
  }

  // Check if user already exists
  const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
  if (existingUser) {
    return next(new AppError("User with this email or phone number already exists.", 400));
  }

  // Create user
  const user = new User({
    name,
    email,
    phone,
    passwordHash: password, // Pre-save hook hashes this
    role,
    isVerified: false,
  });

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

  user.otp = otp;
  user.otpExpires = otpExpires;

  await user.save();

  // Send stubbed SMS containing the OTP
  mockSendSMS(phone, otp);

  return sendSuccess(
    res,
    {
      message: "Registration successful. Please verify your phone using the OTP sent via SMS.",
      userId: user._id,
      phone: user.phone,
    },
    210 // Custom created code/status
  );
});

/**
 * Verify OTP-based registration.
 */
export const verifyOtp = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { phone, otp } = req.body;

  if (!phone || !otp) {
    return next(new AppError("Phone number and OTP code are required.", 400));
  }

  const user = await User.findOne({ phone });
  if (!user) {
    return next(new AppError("User not found.", 404));
  }

  if (user.isVerified) {
    return next(new AppError("User is already verified.", 400));
  }

  if (!user.otp || !user.otpExpires || user.otp !== otp) {
    return next(new AppError("Invalid verification code.", 400));
  }

  if (new Date() > user.otpExpires) {
    return next(new AppError("Verification code has expired. Please request a new one.", 400));
  }

  // Verify user and clear OTP fields
  user.isVerified = true;
  user.otp = undefined;
  user.otpExpires = undefined;
  await user.save();

  // Sign tokens to log the user in immediately
  const accessToken = generateAccessToken({ id: user.id, role: user.role });
  const refreshToken = generateRefreshToken({ id: user.id });

  // Set HTTP-only cookie for refresh token
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });

  return sendSuccess(res, {
    message: "Phone number verified successfully. You are now logged in.",
    accessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isVerified: user.isVerified,
    },
  });
});

/**
 * Log in User and issue tokens.
 */
export const login = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError("Email and password are required.", 400));
  }

  // Find user and include passwordHash for checking
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user) {
    return next(new AppError("Invalid email or password.", 401));
  }

  // Compare passwords
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return next(new AppError("Invalid email or password.", 401));
  }

  // Optional: check if phone is verified
  if (!user.isVerified) {
    return next(new AppError("Please verify your phone number before logging in.", 403));
  }

  // Sign tokens
  const accessToken = generateAccessToken({ id: user.id, role: user.role });
  const refreshToken = generateRefreshToken({ id: user.id });

  // Set HTTP-only cookie for refresh token
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });

  return sendSuccess(res, {
    accessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isVerified: user.isVerified,
    },
  });
});

/**
 * Refresh access token using the HTTP-only refresh cookie.
 */
export const refresh = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const refreshToken = req.cookies?.refreshToken;

  if (!refreshToken) {
    return next(new AppError("Refresh token is missing.", 401));
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);

    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError("User not found.", 404));
    }

    const accessToken = generateAccessToken({ id: user.id, role: user.role });

    return sendSuccess(res, { accessToken });
  } catch (error) {
    return next(new AppError("Invalid or expired refresh token.", 401));
  }
});

/**
 * Log out user and clear refresh cookies.
 */
export const logout = wrapAsync(async (_req: Request, res: Response, _next: NextFunction) => {
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
  });

  return sendSuccess(res, {
    message: "Logged out successfully.",
  });
});

/**
 * Get current user profile.
 */
export const getMe = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const user = await User.findById(userId).select("-passwordHash");
  if (!user) {
    return next(new AppError("User not found.", 404));
  }

  return sendSuccess(res, user);
});

/**
 * Handle Google OAuth Sign-in & Registration.
 */
export const googleLogin = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { credential } = req.body;
  if (!credential) {
    return next(new AppError("Google credential token is required.", 400));
  }

  let email: string | undefined;
  let name: string | undefined;

  try {
    if (env.GOOGLE_CLIENT_ID !== "google_client_id_placeholder") {
      const ticket = await oAuth2Client.verifyIdToken({
        idToken: credential,
        audience: env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload) {
        return next(new AppError("Invalid Google credential payload.", 400));
      }
      email = payload.email;
      name = payload.name;
    } else {
      // In mock/developer mode: decode JWT manually
      const base64Url = credential.split(".")[1];
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      const decodedPayload = JSON.parse(Buffer.from(base64, "base64").toString());
      email = decodedPayload.email;
      name = decodedPayload.name;
    }
  } catch (error) {
    if (env.NODE_ENV === "development") {
      try {
        const base64Url = credential.split(".")[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        const decodedPayload = JSON.parse(Buffer.from(base64, "base64").toString());
        email = decodedPayload.email;
        name = decodedPayload.name;
      } catch (err) {
        return next(new AppError("Failed to verify Google ID token.", 400));
      }
    } else {
      return next(new AppError("Failed to verify Google ID token.", 400));
    }
  }

  if (!email) {
    return next(new AppError("Email not found in Google token.", 400));
  }

  // Find or create User with customer role
  let user = await User.findOne({ email });
  if (!user) {
    // Generate a unique dummy phone number matching schema regex
    let phoneExists = true;
    let dummyPhone = "";
    while (phoneExists) {
      dummyPhone = "+919" + Math.floor(100000000 + Math.random() * 900000000).toString();
      const existing = await User.findOne({ phone: dummyPhone });
      if (!existing) {
        phoneExists = false;
      }
    }

    user = new User({
      name: name || "Google Rider",
      email,
      phone: dummyPhone,
      passwordHash: crypto.randomBytes(16).toString("hex"),
      role: "customer",
      isVerified: true,
    });
    await user.save();
  }

  // Issue tokens
  const accessToken = generateAccessToken({ id: user.id, role: user.role });
  const refreshToken = generateRefreshToken({ id: user.id });

  // Set HTTP-only cookie for refresh token
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });

  return sendSuccess(res, {
    accessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isVerified: user.isVerified,
    },
  });
});

/**
 * Sends OTP to a phone number (creates user if it doesn't exist).
 */
export const sendOtp = wrapAsync(async (req: Request, res: Response, next: NextFunction) => {
  const { phone } = req.body;
  if (!phone) {
    return next(new AppError("Phone number is required.", 400));
  }

  let user = await User.findOne({ phone });
  if (!user) {
    // Create new customer user (unverified)
    user = new User({
      name: "Rider " + phone.slice(-4),
      email: phone.replace("+", "") + "@cyclohyd.com", // dummy unique email
      phone,
      passwordHash: crypto.randomBytes(16).toString("hex"),
      role: "customer",
      isVerified: false,
    });
  }

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

  user.otp = otp;
  user.otpExpires = otpExpires;
  await user.save();

  // Print SMS Stub to console
  console.log(`\n======================================================`);
  console.log(`[SMS STUB] Sent OTP verification code [${otp}] to ${phone}`);
  console.log(`======================================================\n`);

  return sendSuccess(res, {
    message: "OTP sent successfully.",
    phone: user.phone,
  });
});
