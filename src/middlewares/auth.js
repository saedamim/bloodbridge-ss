import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { collection } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";

export const ROLES = { ADMIN: "admin", VOLUNTEER: "volunteer", DONOR: "donor" };

/**
 * Verifies the Bearer JWT (signed with the shared JWT_SECRET) and loads the
 * user from MongoDB. Role and status always come from the database, never from
 * the token, so a block / role change takes effect immediately.
 */
export const verifyToken = async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) throw new HttpError(401, "Unauthorized: token missing");
    if (!env.jwtSecret) throw new HttpError(500, "Server auth is not configured");

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    } catch {
      throw new HttpError(401, "Unauthorized: invalid or expired token");
    }

    const email = payload.email;
    if (!email) throw new HttpError(401, "Unauthorized: invalid token payload");

    const user = await collection("users").findOne({ email });
    if (!user) throw new HttpError(401, "Unauthorized: user not found");

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

// Allow only the listed roles. Use after verifyToken.
export const verifyRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, "Forbidden: insufficient permissions"));
    }
    next();
  };

// Blocks users whose status is "blocked". Use after verifyToken.
export const verifyActive = (req, res, next) => {
  if (!req.user || req.user.status !== "active") {
    return next(new HttpError(403, "Your account is blocked"));
  }
  next();
};
