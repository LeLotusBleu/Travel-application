"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AiEvent } from "@/lib/ai/stream";

export type RunState<Item, Meta> = {
  phase: "idle" | "running" | "done" | "error";
  stage: string;
  chars: number;
  thinking: boolean;
  items: Item[];
  meta: Meta | null;
  summary: string | null;
  caveats: string | null;
  error: string | null;
  elapsed: number;
};

const IDLE = { phase: "idle", stage: "", chars: 0, thinking: true, items: [], meta: null, summary: null, caveats: null, error: null, elapsed: 0 } as const;

/** Read an NDJSON response line by line, calling `onEvent` as each event arrives. */
async function readEvents(url: string, body: FormData, onEvent: (e: AiEvent) => void, signal: AbortSignal) {
  const res = await fetch(url, { method: "POST", body, signal });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as AiEvent);
    }
  }
}

/**
 * Runs one streaming AI request and exposes its live state: current stage, progress, each result as it
 * arrives, and an elapsed-seconds counter so the page never looks stuck.
 */
export function useAiRun<Item, Meta = unknown>(onItem?: (item: Item, index: number, meta: Meta | null) => void) {
  const [state, setState] = useState<RunState<Item, Meta>>({ ...IDLE, items: [] });
  const abort = useRef<AbortController | null>(null);
  const metaRef = useRef<Meta | null>(null);
  const countRef = useRef(0);
  const onItemRef = useRef(onItem);
  useEffect(() => {
    onItemRef.current = onItem;
  });

  const running = state.phase === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setState((s) => ({ ...s, elapsed: s.elapsed + 1 })), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => () => abort.current?.abort(), []);

  const start = useCallback(async (url: string, body: FormData) => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    metaRef.current = null;
    countRef.current = 0;
    setState({ ...IDLE, items: [], phase: "running", stage: "starting" });
    try {
      await readEvents(
        url,
        body,
        (e) => {
          if (e.t === "stage") setState((s) => ({ ...s, stage: e.id }));
          else if (e.t === "progress") setState((s) => ({ ...s, chars: e.chars, thinking: e.thinking }));
          else if (e.t === "meta") {
            metaRef.current = e as unknown as Meta;
            setState((s) => ({ ...s, meta: e as unknown as Meta }));
          } else if (e.t === "item") {
            const item = e.data as Item;
            const index = countRef.current++;
            onItemRef.current?.(item, index, metaRef.current);
            setState((s) => ({ ...s, items: [...s.items, item] }));
          } else if (e.t === "done") setState((s) => ({ ...s, phase: "done", summary: e.summary ?? null, caveats: e.caveats ?? null }));
          else if (e.t === "error") setState((s) => ({ ...s, phase: "error", error: e.message }));
        },
        ctl.signal,
      );
      setState((s) => (s.phase === "running" ? { ...s, phase: "done" } : s));
    } catch (err) {
      if (ctl.signal.aborted) return;
      setState((s) => ({ ...s, phase: "error", error: err instanceof Error ? err.message : "Something went wrong." }));
    }
  }, []);

  const cancel = useCallback(() => {
    abort.current?.abort();
    setState((s) => (s.phase === "running" ? { ...s, phase: "idle" } : s));
  }, []);

  const reset = useCallback(() => setState({ ...IDLE, items: [] }), []);

  return { state, start, cancel, reset };
}
