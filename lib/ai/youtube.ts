/** YouTube content signals: the spoken-word transcript from caption tracks. Pure parsers + one fetcher. */

export type CaptionTrack = { baseUrl: string; languageCode: string; auto: boolean; name: string | null };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

/** Video id from watch, shorts, embed, live or youtu.be links; null when it is not one. */
export function youtubeVideoId(input: string): string | null {
  try {
    const u = new URL(input);
    if (!YT_HOSTS.has(u.hostname)) return null;
    let id: string | null = null;
    if (u.hostname === "youtu.be") id = u.pathname.split("/")[1] ?? null;
    else {
      const m = /^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(u.pathname);
      id = m ? m[1] : u.searchParams.get("v");
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Slice the JSON object that follows `marker` (brace matching, string aware). */
function jsonAfter(html: string, marker: string): unknown {
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const start = html.indexOf("{", at + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(html.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Caption tracks listed in the watch page's embedded player response; [] when none. */
export function extractCaptionTracks(html: string): CaptionTrack[] {
  const pr = jsonAfter(html, "ytInitialPlayerResponse");
  const raw = isObj(pr) && isObj(pr.captions) && isObj(pr.captions.playerCaptionsTracklistRenderer) ? pr.captions.playerCaptionsTracklistRenderer.captionTracks : null;
  if (!Array.isArray(raw)) return [];
  const out: CaptionTrack[] = [];
  for (const t of raw) {
    if (!isObj(t) || typeof t.baseUrl !== "string" || typeof t.languageCode !== "string") continue;
    const nm = isObj(t.name) ? (typeof t.name.simpleText === "string" ? t.name.simpleText : Array.isArray(t.name.runs) && isObj(t.name.runs[0]) && typeof t.name.runs[0].text === "string" ? t.name.runs[0].text : null) : null;
    out.push({ baseUrl: t.baseUrl, languageCode: t.languageCode, auto: t.kind === "asr", name: nm });
  }
  return out;
}

/** English first, then anything; within a language prefer manual captions over auto-generated. */
export function pickTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  if (!tracks.length) return null;
  const score = (t: CaptionTrack) => (t.languageCode.toLowerCase().startsWith("en") ? 2 : 0) + (t.auto ? 0 : 1);
  return [...tracks].sort((a, b) => score(b) - score(a))[0];
}

const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Turn a json3 timedtext document into "[mm:ss] words" lines, one per ~10 s, capped at maxChars. */
export function json3ToText(json: unknown, maxChars = 6000): { text: string; lines: number } | null {
  if (!isObj(json) || !Array.isArray(json.events)) return null;
  const lines: string[] = [];
  let cur = "";
  let curStart = -10_000;
  let total = 0;
  const flush = () => {
    const t = cur.replace(/\s+/g, " ").trim();
    if (t) lines.push(`[${mmss(Math.max(curStart, 0))}] ${t}`);
    cur = "";
  };
  for (const ev of json.events) {
    if (!isObj(ev) || !Array.isArray(ev.segs)) continue;
    const text = ev.segs.map((s) => (isObj(s) && typeof s.utf8 === "string" ? s.utf8 : "")).join("");
    if (!text.trim()) continue;
    const at = typeof ev.tStartMs === "number" ? ev.tStartMs : 0;
    if (at - curStart >= 10_000) {
      flush();
      curStart = at;
    }
    cur += (cur ? " " : "") + text.replace(/\n/g, " ");
  }
  flush();
  const kept: string[] = [];
  for (const l of lines) {
    if (total + l.length + 1 > maxChars) break;
    kept.push(l);
    total += l.length + 1;
  }
  return kept.length ? { text: kept.join("\n"), lines: kept.length } : null;
}

export type Transcript = { text: string; lines: number; lang: string; auto: boolean };

export type TranscriptResult = { transcript: Transcript | null; reason: string | null };
const none = (reason: string): TranscriptResult => ({ transcript: null, reason });

/** Fetch the spoken-word transcript of a YouTube video. Never throws; `reason` says why there is none. */
export async function fetchTranscript(videoId: string): Promise<TranscriptResult> {
  if (!/^[\w-]{11}$/.test(videoId)) return none("not a YouTube video");
  try {
    const page = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": UA, "accept-language": "en", cookie: "CONSENT=YES+1; SOCS=CAI" },
    });
    if (!page.ok) return none("YouTube page unavailable (consent wall or blocked)");
    const html = (await page.text()).slice(0, 3_000_000);
    const track = pickTrack(extractCaptionTracks(html));
    if (!track) return none("no captions on this video");
    const u = new URL(track.baseUrl);
    if (u.protocol !== "https:" || !YT_HOSTS.has(u.hostname)) return none("unexpected caption host");
    u.searchParams.set("fmt", "json3");
    const res = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": UA, "accept-language": "en" } });
    if (!res.ok) return none("captions could not be downloaded");
    const body = await res.text();
    if (!body.trim()) return none("YouTube withheld the captions from our server");
    const parsed = json3ToText(JSON.parse(body));
    return parsed ? { transcript: { ...parsed, lang: track.languageCode, auto: track.auto }, reason: null } : none("no speech in captions");
  } catch {
    return none("captions could not be read");
  }
}
