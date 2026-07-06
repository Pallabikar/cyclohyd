import { Router } from "express";
import {
  createOrder,
  verifyPayment,
  handleWebhook,
  adminRefundPayment,
  payWithWallet,
  topUpWalletOrder,
  verifyWalletTopUp,
} from "../controllers/paymentController";
import { authenticate, authorize } from "../middleware/auth";

const router = Router();

// Webhook endpoint (unauthenticated public endpoint, verifies signature inside controller)
router.post("/webhook", handleWebhook);

// Authenticated customer endpoints
router.post("/create-order", authenticate, createOrder);
router.post("/verify", authenticate, verifyPayment);
router.post("/wallet-pay", authenticate, payWithWallet);
router.post("/wallet-topup", authenticate, topUpWalletOrder);
router.post("/wallet-verify", authenticate, verifyWalletTopUp);

// Administrative Refund endpoint
router.post("/refund", authenticate, authorize("admin"), adminRefundPayment);

export default router;
