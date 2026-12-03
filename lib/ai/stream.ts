/** NDJSON event protocol shared by the AI routes and the Smart add UI. One JSON object per line. */
export type AiEvent =
  | { t: "stage"; id: string }
  | { t: "progress"; chars: number; thinking: boolean }
  | { t: "meta"; origin: unknown; video: unknown; evidence?: unknown; tripId?: string }
  | { t: "item"; data: unknown }
  | { t: "done"; summary?: string | null; caveats?: string | null }
  | { t: "error"; message: string };

const enc = new TextEncoder();

/** Build a streaming NDJSON Response. `run` pushes events with `send`; throwing sends an error event. */
export function ndjsonResponse(run: (send: (e: AiEvent) => void) => Promise<void>, onError: (e: unknown) => string): Response {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: AiEvent) => {
        try {
          controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
        } catch {
          // client went away
        }
      };
      try {
        await run(send);
      } catch (e) {
        send({ t: "error", message: onError(e) });
      }
      try {
        controller.close();
      } catch {
        // already closed
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" },
  });
}

/**
 * Finds complete objects inside `"<key>": [ ... ]` of a JSON document that is still arriving,
 * so each result can be shown the moment the model finishes writing it.
 */
export class ArrayItemExtractor {
  private buf = "";
  private i = 0;
  private started = false;
  private depth = 0;
  private inStr = false;
  private esc = false;
  private objStart = -1;
  private done = false;
  constructor(private readonly key: string) {}

  feed(chunk: string): unknown[] {
    const out: unknown[] = [];
    this.buf += chunk;
    if (this.done) return out;
    if (!this.started) {
      const m = new RegExp(`"${this.key}"\\s*:\\s*\\[`).exec(this.buf);
      if (!m) return out;
      this.started = true;
      this.i = m.index + m[0].length;
    }
    for (; this.i < this.buf.length; this.i++) {
      const c = this.buf[this.i];
      if (this.inStr) {
        if (this.esc) this.esc = false;
        else if (c === "\\") this.esc = true;
        else if (c === '"') this.inStr = false;
        continue;
      }
      if (c === '"') this.inStr = true;
      else if (c === "{") {
        if (this.depth === 0) this.objStart = this.i;
        this.depth++;
      } else if (c === "}") {
        this.depth--;
        if (this.depth === 0 && this.objStart >= 0) {
          try {
            out.push(JSON.parse(this.buf.slice(this.objStart, this.i + 1)));
          } catch {
            // malformed item: skipped, the final whole-document parse decides
          }
          this.objStart = -1;
        }
      } else if (c === "]" && this.depth === 0) {
        this.done = true;
        this.i++;
        break;
      }
    }
    return out;
  }
}
