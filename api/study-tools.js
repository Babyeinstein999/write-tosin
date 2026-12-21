export const config = { maxDuration: 30 };

const SB = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const MODEL_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);
async function fetchWithRetry(url, options, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, options);
      if (response.ok || !RETRYABLE_STATUS.has(response.status) || attempt === attempts - 1) return response;
      const retryAfter = Number(response.headers.get("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 3000)
        : 600 * (2 ** attempt) + Math.floor(Math.random() * 250);
      await sleep(delay);
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) throw error;
      await sleep(600 * (2 ** attempt) + Math.floor(Math.random() * 250));
    }
  }
  if (lastError) throw lastError;
}

async function getUser(token) {
  const r = await fetch(SB + "/auth/v1/user", {
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + token }
  });
  if (!r.ok) return null;
  const user = await r.json();
  return user && user.id ? user : null;
}

async function consumeAllowance(userId, tool, freeLimit, admin, consume = true) {
  const r = await fetch(SB + "/rest/v1/rpc/consume_study_tool", {
    method: "POST",
    headers: {
      apikey: process.env.SUPABASE_SECRET_KEY,
      Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ p_user_id: userId, p_tool: tool, p_free_limit: freeLimit, p_is_admin: admin, p_consume: consume })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("Study tool allowance check failed:", data);
    throw new Error("Study tools need their database setup before they can be used. Please try again later.");
  }
  return Array.isArray(data) ? data[0] : data;
}

async function askModel(prompt, temperature = 0.35, youtubeUrl = "") {
  if (!process.env.GEMINI_API_KEY) throw new Error("The AI service is not configured.");
  const r = await fetchWithRetry(MODEL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [...(youtubeUrl ? [{ fileData: { fileUri: youtubeUrl, mimeType: "video/mp4" } }] : []), { text: prompt }] }],
      generationConfig: { temperature, responseMimeType: "application/json" }
    })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error?.message || "The AI service could not complete this request.");
  const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
  if (!raw) throw new Error("The AI service returned an empty result.");
  try { return JSON.parse(raw.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "")); }
  catch { throw new Error("The AI returned an unexpected format. Please try again."); }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!SB || !process.env.SUPABASE_PUBLISHABLE_KEY || !process.env.SUPABASE_SECRET_KEY) {
    return res.status(500).json({ error: "The server isn't set up correctly yet." });
  }
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Please sign in to use Study Tools.", code: "AUTH" });

  let user;
  try { user = await getUser(token); }
  catch { return res.status(500).json({ error: "Couldn't verify your account. Please try again." }); }
  if (!user) return res.status(401).json({ error: "Your session has expired. Please sign in again.", code: "AUTH" });

  const admins = (process.env.ADMIN_EMAILS || "").toLowerCase().split(",").map(x => x.trim()).filter(Boolean);
  const admin = admins.includes((user.email || "").toLowerCase());
  const { tool, text, youtubeUrl } = req.body || {};
  if (!["flashcards", "assignment", "lesson"].includes(tool)) return res.status(400).json({ error: "Choose a valid study tool." });
  const validYoutube = typeof youtubeUrl === "string" && /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtubeUrl) && youtubeUrl.length <= 500;
  if (tool === "lesson" ? ((!validYoutube && (typeof text !== "string" || text.trim().length < 40)) || (typeof text === "string" && text.length > 12000)) : (typeof text !== "string" || text.trim().length < 40 || text.length > 12000)) {
    return res.status(400).json({ error: "Enter at least 40 characters of text, or provide a valid public YouTube link. Text is limited to 12,000 characters." });
  }

  const freeLimit = 1;
  let access;
  try { access = await consumeAllowance(user.id, tool, freeLimit, admin, false); }
  catch (e) { return res.status(503).json({ error: e.message }); }
  if (!access || !access.allowed) {
    return res.status(403).json({
      error: "You've used your free preview for this tool. Premium access will unlock the full experience.",
      code: "LIMIT",
      usage: access || null
    });
  }

  const premium = admin || access.plan === "premium";
  const prompt = tool === "flashcards"
    ? `Create study flashcards from the source material. Do not add facts that are not in the source. Keep each answer concise and useful for active recall. Return valid JSON only with this shape: {"title":"short deck title","cards":[{"question":"...","answer":"..."}]}. Create exactly ${premium ? 20 : 3} cards, prioritising core concepts, definitions, processes and important distinctions. Avoid duplicate questions. Source material:\n\n${text}`
    : tool === "lesson"
      ? `You are Learn with Tosin, a patient, excellent university-level tutor. Teach the learner the topic below from first principles, using clear language, accurate explanations and useful examples. Adapt the depth to the learner's likely level; define technical terms before relying on them. Do not invent citations, quotations, statistics or source claims. If the prompt contains source notes, stay faithful to them and clearly flag uncertainty. Return valid JSON only with this shape: {"title":"...","introduction":"...","sections":[{"heading":"...","explanation":"...","example":"...","key_points":["..."]}],"knowledge_check":[{"question":"...","answer":"..."}],"summary":"..."}. Create ${premium ? "5 to 7" : "up to 3"} developed lesson sections and ${premium ? "5" : "2"} knowledge-check questions. Include examples and key points where useful. Actually teach the subject rather than merely restating the prompt. Topic and study material:\n\n${text || "Create this lesson from the attached public YouTube video. Explain its actual content accurately."}`
      : premium
        ? `Act as a supportive university assignment tutor. Help the student understand and plan the work, not submit work dishonestly. Do not fabricate facts, references, quotations or page numbers. Identify ambiguities and state assumptions. Return valid JSON only with this shape: {"title":"...","task_summary":"...","requirements":["..."],"thesis_or_central_approach":"...","outline":[{"heading":"...","purpose":"...","points":["..."]}],"research_questions":["..."],"concepts_to_understand":[{"concept":"...","explanation":"..."}],"referencing_checklist":["..."],"next_steps":["..."]}. Give a detailed, practical plan tailored to the prompt. Do not write a complete ready-to-submit assignment. Assignment prompt and any supplied instructions:\n\n${text}`
        : `Act as a supportive university assignment tutor. This is a limited free preview. Help the student understand the task without writing a submission for them. Do not invent facts or references. Return valid JSON only with this shape: {"title":"...","task_summary":"...","requirements":["..."],"outline":[{"heading":"...","purpose":"..."}],"next_steps":["..."]}. Keep the output concise: identify the central task, list up to 3 requirements, give a simple 3-part outline and 2 next steps. Assignment prompt:\n\n${text}`;

  try {
    const result = await askModel(prompt, 0.25, tool === "lesson" && validYoutube ? youtubeUrl : "");
    if (tool === "flashcards" && (!Array.isArray(result.cards) || result.cards.length < 1)) throw new Error("The flashcards could not be prepared. Please try again.");
    if (tool === "lesson" && (!Array.isArray(result.sections) || result.sections.length < 1)) throw new Error("The lesson could not be prepared. Please try again.");
    if (!premium) {
      const consumed = await consumeAllowance(user.id, tool, freeLimit, admin, true);
      if (!consumed || !consumed.allowed) return res.status(403).json({ error: "Your free preview has just been used in another request. Premium access will unlock the full tool.", code: "LIMIT", usage: consumed || null });
      access = consumed;
    }
    return res.status(200).json({ result, access: { plan: admin ? "admin" : access.plan, premium, used: access.used_count, limit: premium ? null : freeLimit } });
  } catch (e) {
    console.error("Study tool generation failed:", e);
    return res.status(502).json({ error: e.message || "Couldn't generate this study material. Please try again." });
  }
}
