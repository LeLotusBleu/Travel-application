import { AiError } from "./opencode";

export type VideoMeta = { source: "tiktok" | "youtube"; url: string; title: string | null; author: string | null; description: string | null; thumbnail: string | null };

const TIKTOK = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);
const YOUTUBE = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

function sourceOf(u: URL): VideoMeta["source"] | null {
  if (u.protocol !== "https:") return null;
  if (TIKTOK.has(u.hostname)) return "tiktok";
  if (YOUTUBE.has(u.hostname)) return "youtube";
  return null;
}

/** Follow short-link redirects by hand so every hop stays on an allowed host (no SSRF). */
async function resolve(input: string): Promise<{ url: URL; source: VideoMeta["source"] }> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AiError("That does not look like a link.", 400);
  }
  for (let hop = 0; hop < 4; hop++) {
    const source = sourceOf(url);
    if (!source) throw new AiError("Only TikTok and YouTube (Shorts) links are supported.", 400);
    const isShort = url.hostname === "vm.tiktok.com" || url.hostname === "vt.tiktok.com";
    if (!isShort) return { url, source };
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    const loc = res.headers.get("location");
    if (!loc) return { url, source };
    url = new URL(loc, url);
  }
  throw new AiError("Too many redirects.", 400);
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** YouTube's description often names the venue; read it from the watch page when we can. */
async function youtubeDescription(url: URL): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "accept-language": "en" } });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 1_500_000);
    const m = /"shortDescription":"((?:[^"\\]|\\.)*)"/.exec(html);
    return m ? (JSON.parse(`"${m[1]}"`) as string).slice(0, 2000) : null;
  } catch {
    return null;
  }
}

export async function fetchVideoMeta(input: string): Promise<VideoMeta> {
  const { url, source } = await resolve(input);
  const endpoint =
    source === "tiktok"
      ? `https://www.tiktok.com/oembed?url=${encodeURIComponent(url.toString())}`
      : `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.toString())}`;
  const [oembed, description] = await Promise.all([getJson(endpoint), source === "youtube" ? youtubeDescription(url) : Promise.resolve(null)]);
  return {
    source,
    url: url.toString(),
    title: str(oembed?.title),
    author: str(oembed?.author_name),
    description,
    thumbnail: str(oembed?.thumbnail_url),
  };
}

/** Download a thumbnail as a data URL for the vision model. https only, no redirects, size-capped. */
export async function fetchThumbnail(src: string): Promise<string | null> {
  try {
    const u = new URL(src);
    if (u.protocol !== "https:") return null;
    const res = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 3_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Extra frames YouTube publishes for every video (~25/50/75% in). Failed or duplicate ones are skipped. */
export async function fetchYoutubeFrames(videoId: string, already: string[] = []): Promise<string[]> {
  if (!/^[\w-]{11}$/.test(videoId)) return [];
  const got = await Promise.all([1, 2, 3].map((n) => fetchThumbnail(`https://i.ytimg.com/vi/${videoId}/hq${n}.jpg`)));
  const seen = new Set(already);
  const out: string[] = [];
  for (const g of got) {
    if (g && !seen.has(g)) {
      seen.add(g);
      out.push(g);
    }
  }
  return out;
}
