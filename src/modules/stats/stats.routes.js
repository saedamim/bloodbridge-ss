import { Router } from "express";
import { verifyToken, verifyRole, ROLES } from "../../middlewares/auth.js";
import { getStats, getRequestsChart } from "./stats.controller.js";

const router = Router();

router.use(verifyToken, verifyRole(ROLES.ADMIN, ROLES.VOLUNTEER));
router.get("/", getStats);
router.get("/requests-chart", getRequestsChart);

export default router;
