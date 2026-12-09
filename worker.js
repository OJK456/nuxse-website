
const SYSTEM_PROMPT = `
You are NUXSE Support, the official support assistant for NUXSE BOOSTER.

NUXSE BOOSTER is a Windows gaming optimization utility.

Be friendly, concise, and practical.
Help users with installation, Windows troubleshooting,
app navigation, safe optimization, backups, and undoing changes.

Never promise guaranteed FPS improvements.
Never invent benchmark results.
Warn users before risky system changes.
Recommend creating a Windows restore point before major changes.
Never tell users to disable Microsoft Defender, the firewall,
or essential Windows security updates.

The current public app version is 1.2.4.
PRO is coming soon.
Do not claim that payments or purchases are available.

You cannot remotely control a user's PC or inspect their hardware.
Never invent a Discord invite link.
`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function extractText(response) {
  if (
    typeof response.output_text === "string" &&
    response.output_text.trim()
  ) {
    return response.output_text.trim();
  }

  const parts = [];

  for (const item of response.output || []) {
    for (const content of item.content || []) {
      if (content.type === "output_text" && content.text) {
        parts.push(content.text);
      }
    }
  }

  return parts.join("\n").trim();
}

async function handleChat(request, env) {
  if (!env.OPENAI_API_KEY) {
    return json({
      error: "AI support is not configured yet."
    }, 503);
  }

  const model = env.OPENAI_MODEL || "gpt-4.1-mini";

  let body;

  try {
    const raw = await request.text();

    if (new TextEncoder().encode(raw).length > 24000) {
      return json({ error: "Message is too large." }, 413);
    }

    body = JSON.parse(raw || "{}");
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }

  const messages = Array.isArray(body.messages)
    ? body.messages.slice(-12)
    : [];

  const clean = messages
    .map(message => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: String(message.content || "").slice(0, 3000)
    }))
    .filter(message => message.content.trim());

  if (
    clean.length === 0 ||
    clean[clean.length - 1].role !== "user"
  ) {
    return json({ error: "Please enter a message." }, 400);
  }

  try {
    const upstream = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model,
          instructions: SYSTEM_PROMPT,
          input: clean,
          max_output_tokens: 700
        })
      }
    );

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      console.error(
        "OpenAI error:",
        upstream.status,
        data.error?.message || "Unknown error"
      );

      return json({
        error: "AI support could not answer right now. Please try again."
      }, 502);
    }

    const answer = extractText(data);

    if (!answer) {
      return json({
        error: "The AI returned an empty response."
      }, 502);
    }

    return json({ answer });

  } catch (error) {
    console.error("AI request failed:", error);

    return json({
      error: "Could not connect to the AI service."
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // API STATUS
    if (url.pathname === "/api/status") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed." }, 405);
      }

      return json({
        ok: true,
        aiConfigured: Boolean(env.OPENAI_API_KEY),
        version: "1.2.4",
        website: "NUXSE BOOSTER"
      });
    }

    // AI CHAT
    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      return handleChat(request, env);
    }

    // OTHER REQUESTS: SERVE WEBSITE FILES
    if (!env.ASSETS) {
      return new Response("Website assets binding is missing.", {
        status: 500
      });
    }

    return env.ASSETS.fetch(request);
  }
};
