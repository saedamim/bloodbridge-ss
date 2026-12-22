import "dotenv/config";

export const env = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGODB_URI,
  dbName: process.env.DB_NAME || "bloodbridge",
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  jwtSecret: process.env.JWT_SECRET,
  stripeKey: process.env.STRIPE_SECRET_KEY,
  aiKey: process.env.AI_API_KEY,
  aiProvider: process.env.AI_PROVIDER || "anthropic", // "anthropic" | "gemini"
  aiModel: process.env.AI_MODEL,
};
