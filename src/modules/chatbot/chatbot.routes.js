import { Router } from "express";
import { rateLimit } from "../../middlewares/rateLimit.js";
import { chat } from "./chatbot.controller.js";

const router = Router();

router.post("/", rateLimit({ windowMs: 60_000, max: 10 }), chat);

export default router;
