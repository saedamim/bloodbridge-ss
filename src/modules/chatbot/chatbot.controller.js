import { HttpError } from "../../utils/httpError.js";
import { askAI } from "./chatbot.service.js";

const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY = 10;

// POST /chatbot { message, history?: [{ role: "user"|"assistant", content }] }
export const chat = async (req, res, next) => {
  try {
    const { message, history = [] } = req.body;
    if (typeof message !== "string" || !message.trim()) throw new HttpError(400, "message is required");
    if (message.length > MAX_MESSAGE_LENGTH) {
      throw new HttpError(400, `message must be at most ${MAX_MESSAGE_LENGTH} characters`);
    }
    if (!Array.isArray(history)) throw new HttpError(400, "history must be an array");

    // Keep only valid recent turns; APIs require the conversation to start with a user turn
    const past = history
      .filter(
        (m) =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    while (past.length && past[0].role !== "user") past.shift();

    // Merge consecutive same-role turns (APIs require alternating roles)
    const messages = [];
    for (const m of [...past, { role: "user", content: message.trim() }]) {
      const last = messages[messages.length - 1];
      if (last?.role === m.role) last.content += `\n${m.content}`;
      else messages.push({ ...m });
    }

    res.json({ reply: await askAI(messages) });
  } catch (err) {
    next(err);
  }
};
