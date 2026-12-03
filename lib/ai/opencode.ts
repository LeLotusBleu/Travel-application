import { z } from "zod";

/**
 * Minimal client for the OpenCode Go OpenAI-compatible chat-completions endpoint.
 * Server-side only: the key must never reach the browser.
 */
const BASE_URL = process.env.OPENCODE_GO_BASE_URL || "https://opencode.ai/inference/go/openai/v1";
// Must be a model whose modalities include images (see https://opencode.ai/zen/go/v1/models).
const MODEL = process.env.OPENCODE_GO_MODEL || "deepseek-v4.1-flash";

export class AiError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

export const aiMock = () => process.env.AI_MOCK === "true";

export type ChatPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type ChatMessage = { role: "system" | "user"; content: string | ChatPart[] };

/** Pull the first JSON object out of a model reply, tolerating ```json fences and stray prose. */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fenced ? fenced[1] : text).trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end <= start) throw new AiError("The AI reply did not contain JSON.");
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    throw new AiError("The AI reply was not valid JSON.");
  }
}

async function call(messages: ChatMessage[], responseFormat: unknown, sessionId: string): Promise<string> {
  const key = process.env.OPENCODE_GO_API_KEY;
  if (!key) throw new AiError("AI is not configured: set OPENCODE_GO_API_KEY (or AI_MOCK=true).", 503);
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      // OpenCode Go asks every client to identify itself and send a session id (routing and prompt caching).
      "user-agent": "trip-planner/1.0",
      "x-opencode-session": sessionId,
    },
    body: JSON.stringify({ model: MODEL, messages, response_format: responseFormat, max_tokens: 8000 }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new AiError(`AI request failed (${res.status}). ${detail}`, res.status === 401 || res.status === 403 ? 503 : 502);
  }
  const json = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new AiError("The AI returned an empty reply.");
  return content;
}

/**
 * Ask the model for JSON matching `schema`. Tries strict json_schema first, then plain json_object
 * (not every Go model supports structured output). The result is always validated with zod.
 */
export async function chatJson<T extends z.ZodType>(messages: ChatMessage[], schema: T, name: string, sessionId: string = crypto.randomUUID()): Promise<z.infer<T>> {
  let content: string;
  try {
    content = await call(messages, { type: "json_schema", json_schema: { name, strict: true, schema: z.toJSONSchema(schema) } }, sessionId);
  } catch (e) {
    if (!(e instanceof AiError) || e.status !== 502) throw e;
    content = await call(messages, { type: "json_object" }, sessionId);
  }
  const parsed = schema.safeParse(extractJson(content));
  if (!parsed.success) throw new AiError("The AI reply did not match the expected shape. Try again.");
  return parsed.data;
}
