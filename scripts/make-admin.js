// Usage: npm run make-admin -- user@example.com
// The user must register on the website first. This promotes them to admin.
import { connectDB, collection } from "../src/config/db.js";

const email = process.argv[2]?.toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- <email>");
  process.exit(1);
}

await connectDB();
const result = await collection("users").updateOne({ email }, { $set: { role: "admin" } });
console.log(result.matchedCount ? `${email} is now an admin` : `No user found with email ${email}`);
process.exit(result.matchedCount ? 0 : 1);
