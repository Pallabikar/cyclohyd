import { Router } from "express";
import { z } from "zod";
import {
  register,
  verifyOtp,
  login,
  refresh,
  logout,
  getMe,
  googleLogin,
  sendOtp,
} from "../controllers/authController";
import { validate } from "../middleware/validation";
import { authenticate } from "../middleware/auth";

const router = Router();

// Zod schema for registration parameters validation
const registerSchema = z.object({
  body: z.object({
    name: z.string().min(2, "Name must be at least 2 characters long"),
    email: z.string().email("Invalid email address"),
    phone: z
      .string()
      .regex(/^\+?[1-9]\d{1,14}$/, "Invalid phone number format (E.164 format expected)"),
    password: z.string().min(6, "Password must be at least 6 characters long"),
    role: z.enum(["customer", "vendor"], {
      errorMap: () => ({ message: "Role must be either 'customer' or 'vendor'." }),
    }),
  }),
});

// Zod schema for OTP verification parameters validation
const verifyOtpSchema = z.object({
  body: z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/, "Invalid phone number format"),
    otp: z.string().length(6, "OTP code must be exactly 6 digits"),
  }),
});

// Zod schema for login parameters validation
const loginSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email address"),
    password: z.string().min(1, "Password is required"),
  }),
});

// Zod schema for Google Login parameters validation
const googleSchema = z.object({
  body: z.object({
    credential: z.string().min(1, "Google credential token is required"),
  }),
});

// Zod schema for Send OTP parameters validation
const sendOtpSchema = z.object({
  body: z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/, "Invalid phone number format"),
  }),
});

router.post("/register", validate(registerSchema), register);
router.post("/verify-otp", validate(verifyOtpSchema), verifyOtp);
router.post("/login", validate(loginSchema), login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/google", validate(googleSchema), googleLogin);
router.post("/send-otp", validate(sendOtpSchema), sendOtp);

// Profile endpoint
router.get("/me", authenticate, getMe);

export default router;
