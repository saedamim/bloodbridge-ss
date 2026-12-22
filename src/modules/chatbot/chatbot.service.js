import { env } from "../../config/env.js";
import { HttpError } from "../../utils/httpError.js";

export const SYSTEM_PROMPT = `You are BloodBridge Assistant, a friendly chatbot on a blood donation website in Bangladesh.
Give basic, easy-to-understand knowledge about blood donation: donor eligibility, preparation before donating, the donation process, aftercare, blood groups and compatibility, and how to use this website (register as a donor, create a request, search donors).
Rules:
- Keep answers short (under 150 words), simple, and use short bullet points when helpful.
- Only answer topics related to blood donation and this website. Politely decline anything else.
- You are not a doctor. Never diagnose or give personal medical advice. For personal health questions, medications, or conditions, tell the user to consult a qualified healthcare professional or the blood bank.
- If someone describes a medical emergency, tell them to contact emergency services or go to the nearest hospital immediately.
- End answers about eligibility, health or aftercare with a one-line reminder to consult a healthcare professional.`;

const callAnthropic = async (messages) => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": env.aiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: env.aiModel || "claude-haiku-5-5",
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages,
    }),
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content?.find((b) => b.type === "text")?.text;
};

// Gemini is sometimes overloaded (503) or rate limited (429): fall back to the next model
const GEMINI_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"];

const callGemini = async (messages) => {
  const models = env.aiModel ? [env.aiModel] : GEMINI_MODELS;
  let lastError;
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": env.aiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
          generationConfig: { maxOutputTokens: 500 },
        }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("");
    }
    lastError = new Error(`Gemini API (${model}) ${res.status}: ${await res.text()}`);
    if (![429, 500, 503].includes(res.status)) break; // other errors will not be fixed by another model
  }
  throw lastError;
};

export const askAI = async (messages) => {
  if (!env.aiKey) throw new HttpError(503, "Chatbot is not configured");
  try {
    const reply = env.aiProvider === "gemini" ? await callGemini(messages) : await callAnthropic(messages);
    if (!reply) throw new Error("Empty AI response");
    return reply.trim();
  } catch (err) {
    console.error(err);
    throw new HttpError(502, "The assistant is unavailable right now. Please try again later.");
  }
};
