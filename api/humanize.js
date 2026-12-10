export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST." });
  }

  const { text, style } = req.body || {};
  if (!text || text.length > 5000) {
    return res.status(400).json({ error: "Enter 1 to 5000 characters." });
  }

  const prompt = `Rewrite the text below so it reads naturally and clearly, in a ${style} style. Keep the meaning and facts the same. Return only the rewritten text.\n\n${text}`;

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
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
