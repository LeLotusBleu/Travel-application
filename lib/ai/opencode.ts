import { z } from "zod";
import { ArrayItemExtractor } from "./stream";

/**
 * Minimal client for the OpenCode Go OpenAI-compatible chat-completions endpoint.
 * Server-side only: the key must never reach the browser.
 */
const BASE_URL = process.env.OPENCODE_GO_BASE_URL || "https://opencode.ai/inference/go/openai/v1";
// Must be a model whose modalities include images (see https://opencode.ai/zen/go/v1/models).
const MODEL = process.env.OPENCODE_GO_MODEL || "deepseek-v4.1-flash";

// Extraction does not need long deliberation. Set OPENCODE_GO_REASONING=high (or empty to omit) to change.
const EFFORT = process.env.OPENCODE_GO_REASONING ?? "low";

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

type Delta = { content: string; reasoning: string };

/** The first few validation problems, short enough for a server log line. */
const issueSummary = (e: z.ZodError) => JSON.stringify(e.issues.slice(0, 4).map((i) => ({ path: i.path.join("."), code: i.code, message: i.message })));

/** One streaming chat-completions request. Calls `onDelta` for every chunk and returns the full content. */
async function callStream(messages: ChatMessage[], responseFormat: unknown, sessionId: string, onDelta: (d: Delta) => void, effort: string = EFFORT): Promise<string> {
  const key = process.env.OPENCODE_GO_API_KEY;
  if (!key) throw new AiError("AI is not configured: set OPENCODE_GO_API_KEY (or AI_MOCK=true).", 503);
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      // OpenCode Go asks every client to identify itself and send a session id (routing and prompt caching).
      "user-agent": "japangogo/1.0",
      "x-opencode-session": sessionId,
    },
    body: JSON.stringify({ model: MODEL, messages, response_format: responseFormat, max_tokens: 8000, stream: true, ...(effort ? { reasoning_effort: effort } : {}) }),
    signal: AbortSignal.timeout(58_000),
  });
  if (!res.ok || !res.body) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new AiError(`AI request failed (${res.status}). ${detail}`, res.status === 401 || res.status === 403 ? 503 : 502);
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let pending = "";
  let content = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    pending += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = pending.indexOf("\n")) !== -1) {
      const line = pending.slice(0, nl).trim();
      pending = pending.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const delta = (JSON.parse(payload) as { choices?: { delta?: { content?: string | null; reasoning_content?: string | null } }[] }).choices?.[0]?.delta;
        const d: Delta = { content: delta?.content ?? "", reasoning: delta?.reasoning_content ?? "" };
        content += d.content;
        if (d.content || d.reasoning) onDelta(d);
      } catch {
        // keep-alive or partial line: ignore
      }
    }
  }
  if (!content.trim()) throw new AiError("The AI returned an empty reply.");
  return content;
}

export type StreamHandlers<Item> = {
  /** A result the model has finished writing (already validated). */
  onItem: (item: Item) => void;
  /** Characters written so far; `thinking` is true while only reasoning tokens have arrived. */
  onProgress: (chars: number, thinking: boolean) => void;
};

/**
 * Ask the model for JSON matching `schema` and stream it: each complete object of `arrayKey` is validated
 * with `itemSchema` and handed to `onItem` as soon as it is written. Tries strict json_schema first, then
 * plain json_object (not every Go model supports structured output). Returns the validated whole result.
 */
export async function chatJsonStream<S extends z.ZodType, I extends z.ZodType>(opts: {
  messages: ChatMessage[];
  schema: S;
  name: string;
  arrayKey: string;
  itemSchema: I;
  handlers: StreamHandlers<z.infer<I>>;
  sessionId?: string;
  /** Reasoning effort for this call; defaults to OPENCODE_GO_REASONING ("low"). "none" skips thinking. */
  effort?: string;
}): Promise<z.infer<S> | null> {
  const { messages, schema, name, arrayKey, itemSchema, handlers } = opts;
  const sessionId = opts.sessionId ?? crypto.randomUUID();
  let emitted = 0;
  const run = async (format: unknown) => {
    const extractor = new ArrayItemExtractor(arrayKey);
    let chars = 0;
    let thinking = true;
    emitted = 0;
    return callStream(messages, format, sessionId, (d) => {
      if (d.content) {
        thinking = false;
        chars += d.content.length;
        for (const raw of extractor.feed(d.content)) {
          const parsed = itemSchema.safeParse(raw);
          if (parsed.success) {
            emitted++;
            handlers.onItem(parsed.data);
          } else {
            console.error(`[ai] ${name}: an item was rejected: ${issueSummary(parsed.error)}`);
          }
        }
      }
      handlers.onProgress(chars, thinking);
    }, opts.effort);
  };

  let content: string;
  try {
    content = await run({ type: "json_schema", json_schema: { name, strict: true, schema: z.toJSONSchema(schema) } });
  } catch (e) {
    if (!(e instanceof AiError) || e.status !== 502 || emitted > 0) throw e;
    content = await run({ type: "json_object" });
  }

  // Models sometimes cut off (token limit) or wrap the JSON in prose. Items already streamed to the traveller
  // are still good, so keep them; with nothing shown yet, ask once more before giving up.
  let json: unknown;
  try {
    json = extractJson(content);
  } catch {
    console.error(`[ai] unreadable reply for ${name} (${content.length} chars, ${emitted} items shown): ${content.slice(0, 200)} ... ${content.slice(-200)}`);
    if (emitted > 0) return null;
    json = extractJson(await run({ type: "json_object" }));
  }

  const whole = schema.safeParse(json);
  if (whole.success) return whole.data;
  console.error(`[ai] ${name}: reply did not match the schema (${emitted} items shown): ${issueSummary(whole.error)}`);
  if (emitted > 0) return null; // we already showed good items; skip the trailing summary
  throw new AiError("The AI reply did not match the expected shape. Try again.");
}
