const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen2.5:3b";

export async function ollamaChat(
  systemPrompt: string,
  userMessage: string,
  timeoutMs: number = 30000
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          {role: "system", content: systemPrompt},
          {role: "user", content: userMessage},
        ],
        stream: false,
        options: {
          temperature: 0.7,
          num_predict: 1024,
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Ollama request failed (${response.status}): ${body}`);
    }

    const data = await response.json();

    if (!data.message || !data.message.content) {
      throw new Error("Ollama response did not contain expected message field");
    }

    return data.message.content;
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}
