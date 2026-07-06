import { Router } from "express";
import { getNearbyReturnHubs } from "../controllers/hubController";

const router = Router();

router.get("/nearby-return", getNearbyReturnHubs);

export default router;
