export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const { text, style } = req.body;

    const prompt = `
Rewrite this text so it sounds natural, human, and authentic.

Style: ${style}

Text:
${text}
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt
                }
              ]
            }
          ]
        })
      }
    );

    const data = await response.json();

   console.log(JSON.stringify(data));
    const result =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No response returned.";

    return res.status(200).json({
      result
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message
    });
  }
}
