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
  Light: { temp: 0.5, rule: "light polish: fix grammar, punctuation and awkward or repetitive wording. Keep the original sentences and structure as much as possible" },
  Medium: { temp: 0.7, rule: "moderate edit: reword sentences for clarity and flow while keeping the original structure and order of ideas" },
  Strong: { temp: 0.9, rule: "full rewrite: rebuild sentences and paragraphs for clarity and natural flow, keeping the meaning, facts and order of ideas" }
};

const MODEL_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

async function askModel(prompt, temperature) {
  const response = await fetch(MODEL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature } })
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

function numbersIn(s) {
  return [...new Set((s.match(/\d[\d,.]*\d|\d/g) || []).map(n => n.replace(/[,.]+$/, "")))];
}
function missingNumbers(original, result) {
  const flat = result.replace(/,/g, "");
  return numbersIn(original).filter(n => !result.includes(n) && !flat.includes(n.replace(/,/g, "")));
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });

  const { text, style, strength } = req.body || {};
  if (typeof text !== "string" || !text.trim() || text.length > 5000) {
    return res.status(400).json({ error: "Enter 1 to 5000 characters." });
  }

  const tone = TONES[style] || TONES.Standard;
  const level = STRENGTH[strength] || STRENGTH.Medium;

  const rewritePrompt = `You are an expert human editor. Rewrite the draft below so it reads clearly and naturally. Tone: ${tone}. Editing strength: ${level.rule}.

Rules:
- Keep every fact, name, number, date and the original meaning. Never invent facts, quotes, sources or examples.
- Cut filler and stock phrases ("it is important to note", "in today's world", "in conclusion", "furthermore", "plays a crucial role").
- Prefer specific, concrete words over vague ones. Vary sentence length and avoid starting many sentences the same way.
- Keep the tone consistent with the one requested.
- Do not make claims stronger or weaker than the original. Keep hedges and degrees of certainty (for example, "plays a significant role in reducing" must not become "lowers").
- Do not add new transition words such as "ultimately", "notably" or "overall" unless the original had one.
- Return only the rewritten text, with no introduction or notes.

Draft:
${text}`;

  try {
    const firstPass = await askModel(rewritePrompt, level.temp);
    let finalText = firstPass;

    try {
      const reviewPrompt = `You are a meticulous proofreader. Below are an ORIGINAL text and a REWRITE of it. Improve the REWRITE and return the corrected version.

Check and fix:
1. Meaning: every fact, number, name, date and claim in the ORIGINAL must be in the REWRITE, unchanged.  Keep the same level of certainty: do not turn cautious wording ("suggests", "may", "plays a role") into stronger claims. Restore anything dropped or altered. Remove anything the ORIGINAL does not support.
2. Tone: it should stay ${tone}.
3. Clarity: fix awkward, vague or repetitive phrasing and any remaining filler.
4. Correctness: fix grammar, spelling and punctuation.
5. Do not make it longer than needed and do not add new ideas.

Return only the final text, with no introduction, notes or labels.

ORIGINAL:
${text}

REWRITE:
${firstPass}`;
      finalText = await askModel(reviewPrompt, 0.3);
    } catch (reviewError) {
      console.log("Review step failed, using first pass.", reviewError);
    }

    let missing = missingNumbers(text, finalText);
    if (missing.length) {
      try {
        finalText = await askModel(`The REWRITE below is missing these numbers from the ORIGINAL: ${missing.join(", ")}. Return the REWRITE with those numbers restored exactly where they belong, changing nothing else. Return only the text.\n\nORIGINAL:\n${text}\n\nREWRITE:\n${finalText}`, 0.2);
        missing = missingNumbers(text, finalText);
      } catch (fixError) {
        console.log("Number fix failed.", fixError);
      }
    }

    const out = { result: finalText };
    if (missing.length) out.warning = "Check these numbers against your original: " + missing.join(", ") + ".";
    return res.status(200).json(out);
  } catch (error) {
    console.log(error);
    return res.status(500).json({ error: error.message || "Server error. Try again." });
  }
}
