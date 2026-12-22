import { MongoClient, ServerApiVersion } from "mongodb";
import { env } from "./env.js";

let client;
let db;

// Reuses one connection (important for serverless deploys like Vercel)
export async function connectDB() {
  if (db) return db;
  if (!env.mongoUri) throw new Error("MONGODB_URI is not set");
  client = new MongoClient(env.mongoUri, {
    serverApi: { version: ServerApiVersion.v1, strict: false, deprecationErrors: true },
  });
  await client.connect();
  db = client.db(env.dbName);
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("funds").createIndex({ paymentIntentId: 1 }, { unique: true });
  return db;
}

export const collection = (name) => {
  if (!db) throw new Error("Database not connected");
  return db.collection(name);
};
