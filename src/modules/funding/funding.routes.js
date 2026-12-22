import { Router } from "express";
import { verifyToken, verifyActive } from "../../middlewares/auth.js";
import { createPaymentIntent, saveFund, getFunds } from "./funding.controller.js";

const router = Router();

router.get("/", verifyToken, getFunds);
router.post("/create-payment-intent", verifyToken, verifyActive, createPaymentIntent);
router.post("/", verifyToken, verifyActive, saveFund);

export default router;
