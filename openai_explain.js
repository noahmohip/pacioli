import OpenAI from "openai";

export async function explainMistake({ question, yourAnswer, correctAnswer, topic, chapter }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      mode: "heuristic",
      explanation: [
        `Topic: ${topic || "General"} (Chapter ${chapter ?? "?"})`,
        "1) Restate the question in your own words.",
        "2) Identify account types (asset/liability/equity/revenue/expense) and the rule they follow.",
        "3) Apply the rule, then do a quick check (would this break the accounting equation?).",
        `You chose: ${yourAnswer}`,
        `Correct: ${correctAnswer}`,
        "Next time: name the accounts first, then decide which side makes them increase/decrease."
      ].join("\n")
    };
  }

  const client = new OpenAI({ apiKey });

  const input = [
    { role: "system", content: "You are a friendly accounting tutor. Explain the student's mistake in 6-10 short steps. Use simple language. Include a core rule, keyword cues, a quick check, and one tiny follow-up question." },
    { role: "user", content: `Chapter: ${chapter}\nTopic: ${topic}\nQuestion: ${question}\nStudent answer: ${yourAnswer}\nCorrect answer: ${correctAnswer}\nExplain why the correct answer is correct and why the student's choice is wrong.` }
  ];

  const resp = await client.responses.create({ model: "gpt-5", input });
  return { mode: "openai", explanation: resp.output_text || "No explanation returned." };
}
