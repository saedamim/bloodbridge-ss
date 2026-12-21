import { Router } from "express";
import { verifyToken, verifyRole, verifyActive, ROLES } from "../../middlewares/auth.js";
import {
  createRequest,
  getPublicRequests,
  getMyRequests,
  getMyRecentRequests,
  getAllRequests,
  getRequestById,
  updateRequest,
  deleteRequest,
  donateToRequest,
  updateRequestStatus,
} from "./donationRequests.controller.js";

const router = Router();

router.get("/public", getPublicRequests);

// Fixed paths must stay above "/:id"
router.get("/my", verifyToken, getMyRequests);
router.get("/my/recent", verifyToken, getMyRecentRequests);
router.get("/", verifyToken, verifyRole(ROLES.ADMIN, ROLES.VOLUNTEER), getAllRequests);

router.post("/", verifyToken, verifyActive, createRequest);
router.get("/:id", verifyToken, getRequestById);
router.patch("/:id", verifyToken, verifyActive, updateRequest);
router.delete("/:id", verifyToken, verifyActive, deleteRequest);
router.patch("/:id/donate", verifyToken, verifyActive, donateToRequest);
router.patch("/:id/status", verifyToken, verifyActive, updateRequestStatus);

export default router;
