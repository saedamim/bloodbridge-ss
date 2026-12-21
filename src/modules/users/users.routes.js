import { Router } from "express";
import { verifyToken, verifyRole, ROLES } from "../../middlewares/auth.js";
import {
  registerUser,
  getMe,
  updateMe,
  getAllUsers,
  updateUserStatus,
  updateUserRole,
} from "./users.controller.js";

const router = Router();

router.post("/", registerUser);

router.get("/me", verifyToken, getMe);
router.patch("/me", verifyToken, updateMe);

router.get("/", verifyToken, verifyRole(ROLES.ADMIN), getAllUsers);
router.patch("/:id/status", verifyToken, verifyRole(ROLES.ADMIN), updateUserStatus);
router.patch("/:id/role", verifyToken, verifyRole(ROLES.ADMIN), updateUserRole);

export default router;
