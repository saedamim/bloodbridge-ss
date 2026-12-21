import { Router } from "express";
import { verifyToken } from "../../middlewares/auth.js";

const router = Router();

// Returns the logged-in user's DB record (role + status). Client uses this
// after login / page reload to restore the session and pick the dashboard.
router.get("/me", verifyToken, (req, res) => {
  const { _id, name, email, avatar, role, status } = req.user;
  res.json({ _id, name, email, avatar, role, status });
});

export default router;
