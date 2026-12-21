import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { notFound, errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.use(cors({ origin: env.clientUrl.split(","), credentials: true }));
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

app.use(notFound);
app.use(errorHandler);

export default app;
