import { HttpError } from "../utils/httpError.js";

// Simple in-memory limiter (per server instance). Protects the paid AI key.
export const rateLimit = ({ windowMs, max }) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const recent = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return next(new HttpError(429, "Too many requests, please slow down"));
    }
    recent.push(now);
    hits.set(req.ip, recent);
    if (hits.size > 5000) hits.clear(); // keep memory bounded
    next();
  };
};
