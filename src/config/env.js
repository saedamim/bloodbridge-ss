import "dotenv/config";

export const env = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGODB_URI,
  dbName: process.env.DB_NAME || "bloodbridge",
  // comma separated; a trailing slash would never match the browser's Origin header
  clientUrls: (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")
    .map((url) => url.trim().replace(/\/+$/, ""))
    .filter(Boolean),
  jwtSecret: process.env.JWT_SECRET,
  stripeKey: process.env.STRIPE_SECRET_KEY,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  aiKey: process.env.AI_API_KEY,
  aiProvider: process.env.AI_PROVIDER || "gemini", // "anthropic" | "gemini"
  aiModel: process.env.AI_MODEL,
};
