import { Router } from "express";
import { searchDonors } from "./donors.controller.js";

const router = Router();

router.get("/search", searchDonors);

export default router;
