import { Router } from "express";
import { verifyToken, verifyActive } from "../../middlewares/auth.js";
import { createCheckout, confirmCheckout, createPaymentIntent, saveFund, getFunds } from "./funding.controller.js";

const router = Router();

router.get("/", verifyToken, getFunds);
router.post("/checkout", verifyToken, verifyActive, createCheckout);
router.post("/confirm", verifyToken, confirmCheckout);
router.post("/create-payment-intent", verifyToken, verifyActive, createPaymentIntent);
router.post("/", verifyToken, verifyActive, saveFund);

export default router;
