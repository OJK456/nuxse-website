const SYSTEM_PROMPT = `You are NUXSE Support, the friendly support agent for NUXSE BOOSTER, a Windows gaming optimization utility. Be concise, practical, and honest. Help with installation, Windows troubleshooting, app navigation, safe optimization, backups and undo. Never claim a tweak guarantees FPS gains. Warn users before risky system changes; recommend creating a restore point and changing one setting at a time. Do not tell users to disable Microsoft Defender, firewall, or essential security updates. If asked about unsupported features, say so. The current public app version is 1.2.4. Direct users to the official Discord configured on the website for human support; do not invent an invite URL. You cannot remotely control their PC or inspect their hardware.`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    }
  });
}

function extractText(response) {
  if (typeof response.output_text === "string" && response.output_text.trim()) {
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
      error: "The AI agent is not connected yet. The site owner must add OPENAI_API_KEY to Cloudflare."
    }, 503);
  }

  if (!env.OPENAI_MODEL) {
    return json({
      error: "The AI model is not configured yet. The site owner must add OPENAI_MODEL to Cloudflare."
    }, 503);
  }

  const length = Number(request.headers.get("content-length") || 0);

  if (length > 24000) {
    return json({ error: "Request too large." }, 413);
  }

  let body;

  try {
    const raw = await request.text();

    if (new TextEncoder().encode(raw).length > 24000) {
      return json({ error: "Request too large." }, 413);
    }

    body = JSON.parse(raw || "{}");
  } catch {
    return json({ error: "Invalid JSON." }, 400);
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

  if (!clean.length || clean[clean.length - 1].role !== "user") {
    return json({ error: "Please enter a message." }, 400);
  }

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        instructions: SYSTEM_PROMPT,
        input: clean,
        max_output_tokens: 700
      })
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      console.error("AI provider error:", upstream.status, data.error?.message || "unknown");

      return json({
        error: "The AI service could not answer right now. Please try again shortly."
      }, 502);
    }

    const answer = extractText(data);

    if (!answer) {
      return json({
        error: "The AI service returned an empty answer. Please try again."
      }, 502);
    }

    return json({ answer });
  } catch (error) {
    console.error("AI request failed:", error);

    return json({
      error: "Could not reach the AI service. Please try again."
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed." }, 405);
      }

      return json({
        ok: true,
        aiConfigured: Boolean(env.OPENAI_API_KEY && env.OPENAI_MODEL),
        version: "1.0.0"
      });
    }

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      return handleChat(request, env);
    }

    return json({ error: "Not found." }, 404);
  }
};