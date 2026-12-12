const TONES = {
  Standard: "clear, natural and balanced, like a thoughtful person writing carefully",
  Professional: "polished and direct, like a competent colleague writing to a client",
  Academic: "formal and precise, with measured claims, but not stuffy or padded",
  Blog: "warm, engaging and conversational, written to a reader",
  Casual: "relaxed and friendly, like a message to a friend, with contractions",
  Creative: "vivid and expressive, with fresh imagery and a distinct voice",
  Scientific: "exact and objective, with careful wording and no exaggeration",
  Technical: "precise and practical, with concrete terms and no fluff"
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST." });
  }

  const { text, style } = req.body || {};
  if (!text || text.length > 5000) {
    return res.status(400).json({ error: "Enter 1 to 5000 characters." });
  }

  const tone = TONES[style] || TONES.Standard;

  const prompt = `You are an expert human editor. Rewrite the draft below so it reads like a skilled person wrote it. Tone: ${tone}.

Rules:
- Keep every fact, number, name and the overall meaning. Never invent facts, quotes or sources.
- Cut filler and stock phrases ("it is important to note", "in today's world", "in conclusion", "delve", "furthermore", "plays a crucial role").
- Vary sentence length. Mix short, direct sentences with longer ones. Don't start many sentences the same way.
- Prefer concrete, specific words over vague abstract ones. Use active voice where it reads better.
- Keep the paragraph structure unless it hurts clarity. Avoid forced lists and neat "rule of three" patterns.
- Don't add jokes, slang, typos or mistakes. The result should simply be good writing.
- Return only the rewritten text, with no introduction or notes.

Draft:
${text}`;

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.8 }
        })
      }
    );
    const data = await response.json();

    if (!response.ok) {
      console.log(data);
      return res.status(response.status).json({ error: data.error?.message || "AI request failed." });
    }

    const result = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
    return res.status(200).json({ result: result || "No result. Try again." });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
