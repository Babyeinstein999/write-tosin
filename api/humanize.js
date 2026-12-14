export const config = { maxDuration: 30 };

const TONES = {
  Student: "natural university student writing: clear, intelligent and authentic, without sounding overly formal or padded",
  Standard: "clear, natural and balanced, like a thoughtful person writing carefully",
  Professional: "polished and direct, like a competent colleague writing to a client",
  Academic: "formal and precise, with measured claims, but not stuffy or padded",
  Blog: "warm, engaging and conversational, written to a reader",
  Casual: "relaxed and friendly, like a message to a friend, with contractions",
  Creative: "vivid and expressive, with fresh imagery and a distinct voice",
  Scientific: "exact and objective, with careful wording and no exaggeration",
  Technical: "precise and practical, with concrete terms and no fluff"
};

const STRENGTH = {
  Light: "light polish: fix awkward or repetitive wording and keep the original sentences and structure as much as possible",
  Medium: "moderate edit: reword sentences for clarity and flow while keeping the original structure and order of ideas",
  Strong: "full rewrite: rebuild sentences and paragraphs for clarity and natural flow, keeping only the meaning, facts and order of ideas"
};

const MODEL_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

async function askModel(prompt, temperature) {
  const response = await fetch(MODEL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature }
    })
  });
  const data = await response.json();
  if (!response.ok) {
    console.log(data);
    throw new Error(data.error?.message || "AI request failed.");
  }
  const out = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
  if (!out) throw new Error("No result. Try again.");
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST." });
  }

  const { text, style, strength } = req.body || {};
  if (!text || text.length > 5000) {
    return res.status(400).json({ error: "Enter 1 to 5000 characters." });
  }

  const tone = TONES[style] || TONES.Standard;
const level = STRENGTH[strength] || STRENGTH.Medium;

  const rewritePrompt =`You are an expert human editor. Rewrite the draft below so it reads like a skilled person wrote it. Tone: ${tone}. Editing strength: ${level}.

Rules:
- Keep every fact, number, name and the overall meaning. Never invent facts, quotes or sources.
- Cut filler and stock phrases ("it is important to note", "in today's world", "in conclusion", "delve", "furthermore", "plays a crucial role").
- Vary sentence length. Mix short, direct sentences with longer ones. Don't start many sentences the same way.
- Prefer concrete, specific words over vague abstract ones. Use active voice where it reads better.
- Keep the paragraph structure unless it hurts clarity. Avoid forced lists and neat "rule of three" patterns.
- Don't add jokes, slang, typos or mistakes. The result should simply be good writing.
- Return only the rewritten text, with no introduction or notes.​‌



Draft:
${text}`;

  try {
    const firstPass = await askModel(rewritePrompt, 0.9);

    let finalText = firstPass;
    try {
      const reviewPrompt = `You are an experienced human editor.

Your task is to make the rewrite feel naturally written by a real person.

Keep all facts unchanged.

Avoid predictable writing patterns.

Vary the rhythm of sentences.

Allow some sentences to be short and direct.

Avoid making the writing sound overly polished or formulaic.

Return only the revised text.
Check and fix:
1. Meaning: every fact, number, name and claim in the ORIGINAL must be in the REWRITE, unchanged. Restore anything dropped or altered. Remove anything the ORIGINAL doesn't support.
2. Tone: it should stay ${tone}.
3. Clarity: fix awkward, vague or repetitive phrasing, and any remaining filler or stock phrases.
4. Correctness: fix grammar, spelling and punctuation.
5. Don't make it longer than needed, and don't add new ideas.

Return only the final text, with no introduction, notes or labels.

ORIGINAL:
${text}

REWRITE:
${firstPass}`;
      finalText = await askModel(reviewPrompt, 0.7);
    } catch (reviewError) {
      console.log("Review step failed, using first pass.", reviewError);
    }

    return res.status(200).json({ result: finalText });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ error: error.message || "Server error. Try again." });
  }
}
