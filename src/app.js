import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import authRoutes from "./modules/auth/auth.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import donationRoutes from "./modules/donation-requests/donationRequests.routes.js";
import donorsRoutes from "./modules/users/donors.routes.js";
import locationsRoutes from "./modules/locations/locations.routes.js";
import fundingRoutes from "./modules/funding/funding.routes.js";
import statsRoutes from "./modules/stats/stats.routes.js";
import chatbotRoutes from "./modules/chatbot/chatbot.routes.js";
import { notFound, errorHandler } from "./middlewares/errorHandler.js";

const app = express();
app.set("trust proxy", 1); // correct client IP behind Vercel/Render proxies

app.use(cors({ origin: env.clientUrls, credentials: true }));
// Stripe signs the exact bytes it sends, so this route must see the body before it is parsed
app.use("/funding/webhook", express.raw({ type: "application/json" }));
app.use(express.json());

// Ensure DB is connected before any request (works locally and serverless)
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.get("/", (req, res) => res.json({ name: "BloodBridge API", status: "ok" }));

app.use("/auth", authRoutes);
app.use("/users", usersRoutes);
app.use("/donors", donorsRoutes);
app.use("/locations", locationsRoutes);
app.use("/donation-requests", donationRoutes);
app.use("/funding", fundingRoutes);
app.use("/stats", statsRoutes);
app.use("/chatbot", chatbotRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
