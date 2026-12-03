import { type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { aiMock, AiError, chatJsonStream, type ChatPart } from "@/lib/ai/opencode";
import { spotSchema, spotsResultSchema, type Spot } from "@/lib/ai/schemas";
import { ndjsonResponse } from "@/lib/ai/stream";
import { fetchThumbnail, fetchVideoMeta, fetchYoutubeFrames, type VideoMeta } from "@/lib/ai/video-source";
import { fetchTranscript, youtubeVideoId, type Transcript } from "@/lib/ai/youtube";

export const runtime = "nodejs";
export const maxDuration = 60;

type Origin = { placeId: string | null; name: string; nameLocal: string | null; address: string | null; city: string | null; lat: number | null; lng: number | null };
/** One line of the "What we looked at" list the UI shows. */
type Evidence = { id: string; label: string; ok: boolean; detail?: string };
const MAX_SHOTS = 8;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MOCK: Spot[] = [
  {
    name: "Sample Dim Sum House", nameLocal: "示例点心楼", kind: "restaurant", category: "Dim sum", city: "Guangzhou",
    recommendation: "Order the shrimp rice rolls and baked BBQ pork buns.",
    price: { currency: "CNY", min: 70, max: 100, per: "person", approxBaseMin: 13, approxBaseMax: 18 },
    bestTime: "Weekday mornings, before 10:00",
    route: { totalMinutes: 28, costEstimate: "Metro about CNY 5", steps: [{ mode: "walk", text: "Walk to the nearest metro station", minutes: 6 }, { mode: "train", text: "Metro Line 3 toward Panyu Square, 5 stops", minutes: 16 }, { mode: "walk", text: "Walk to the restaurant", minutes: 6 }] },
    evidence: "Said at 0:12: 'shrimp rice rolls'; named in the caption", confidence: "medium",
  },
];

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/ai/video">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const { supabase } = auth;

  const { data: trip } = await supabase.from("trips").select("id, name, timezone, base_currency").eq("id", tripId).maybeSingle();
  if (!trip) return badRequest("Trip not found", 404);

  const form = await request.formData().catch(() => null);
  if (!form) return badRequest("Send the request as form data.");
  const url = String(form.get("url") ?? "").trim();
  const caption = String(form.get("caption") ?? "").trim().slice(0, 12000);
  const dayId = String(form.get("dayId") ?? "");
  const originPlaceId = String(form.get("originPlaceId") ?? "");
  const shots = form.getAll("images").filter((f): f is File => f instanceof File).slice(0, MAX_SHOTS);
  if (!url && !caption && shots.length === 0) return badRequest("Paste a TikTok/YouTube link, a caption, or add a screenshot.");
  for (const f of shots) if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > 4_000_000) return badRequest("Screenshots must be JPEG/PNG/WebP/GIF under 4 MB.", 413);

  // ---- where the traveller is on that day: the chosen place, else the day's hotel, else its first stop.
  let origin: Origin | null = null;
  let city: string | null = null;
  if (dayId) {
    const { data: day } = await supabase.from("days").select("id, date, city").eq("id", dayId).eq("trip_id", tripId).maybeSingle();
    if (!day) return badRequest("That day is not in this trip", 404);
    city = day.city;
    const { data: stops } = await supabase.from("stops").select("position, place:places(id, name, name_ja, address, kind, lat, lng)").eq("day_id", dayId).eq("trip_id", tripId).order("position");
    type P = { id: string; name: string; name_ja: string | null; address: string | null; kind: string; lat: number | null; lng: number | null };
    const places = ((stops ?? []) as unknown as { place: P }[]).map((s) => s.place).filter(Boolean);
    let pick = originPlaceId ? places.find((p) => p.id === originPlaceId) : undefined;
    if (originPlaceId && !pick) {
      const { data } = await supabase.from("places").select("id, name, name_ja, address, kind, lat, lng").eq("id", originPlaceId).eq("trip_id", tripId).maybeSingle();
      pick = (data as P | null) ?? undefined;
    }
    pick ??= places.find((p) => p.kind === "hotel") ?? places[0];
    if (pick) origin = { placeId: pick.id, name: pick.name, nameLocal: pick.name_ja, address: pick.address, city, lat: pick.lat, lng: pick.lng };
  }

  const shotParts: ChatPart[] = [];
  for (const f of shots) shotParts.push({ type: "image_url", image_url: { url: `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString("base64")}` } });

  return ndjsonResponse(
    async (send) => {
      // ---- link metadata
      let meta: VideoMeta | null = null;
      if (url) {
        send({ t: "stage", id: "link" });
        meta = await fetchVideoMeta(url);
      }
      const video = meta ? { source: meta.source, url: meta.url, title: meta.title, author: meta.author, thumbnail: meta.thumbnail } : null;
      const hasCaption = Boolean(meta?.title || meta?.description || caption);
      const captionEv: Evidence = { id: "caption", label: "Title and description", ok: hasCaption, ...(hasCaption ? {} : { detail: "none found" }) };
      const userEv: Evidence = { id: "user-frames", label: "Your screenshots / frames", ok: shots.length > 0, detail: shots.length ? String(shots.length) : "none added" };
      // `evidence` is not in AiEvent's meta type yet; spreading keeps the call type-safe.
      const sendMeta = (evidence: Evidence[]) => send({ t: "meta", origin, video, ...{ evidence } });
      sendMeta([captionEv, { id: "transcript", label: "Spoken words", ok: false, detail: "checking" }, { id: "frames", label: "Video frames", ok: false, detail: "checking" }, userEv]);

      // ---- what is said and what is shown, fetched at the same time
      send({ t: "stage", id: "transcript" });
      const ytId = meta?.source === "youtube" ? youtubeVideoId(meta.url) : null;
      let transcriptWhy = meta?.source === "tiktok" ? "TikTok only shares the title and cover image" : "no video link given";
      const transcriptJob = ytId ? fetchTranscript(ytId) : Promise.resolve(null);
      const framesJob = (async () => {
        const t = meta?.thumbnail ? await fetchThumbnail(meta.thumbnail) : null;
        const more = ytId ? await fetchYoutubeFrames(ytId, t ? [t] : []) : [];
        return { thumb: t, extra: more };
      })();
      const r = await transcriptJob;
      send({ t: "stage", id: "frames" });
      const { thumb, extra } = await framesJob;
      const transcript: Transcript | null = r?.transcript ?? null;
      if (r) transcriptWhy = r.reason ?? "unavailable";
      const transcriptEv: Evidence = transcript
        ? { id: "transcript", label: transcript.auto ? "Spoken words (auto captions)" : "Spoken words (captions)", ok: true, detail: `${transcript.lines} lines` }
        : { id: "transcript", label: "Spoken words", ok: false, detail: transcriptWhy };
      const videoFrames = [...(thumb ? [thumb] : []), ...extra];
      const framesEv: Evidence = videoFrames.length
        ? { id: "frames", label: "Video frames", ok: true, detail: `${videoFrames.length} frame${videoFrames.length === 1 ? "" : "s"}${meta?.source === "tiktok" ? " (cover image only)" : ""}` }
        : { id: "frames", label: "Video frames", ok: false, detail: "no thumbnails available" };
      sendMeta([captionEv, transcriptEv, framesEv, userEv]);

      const parts: ChatPart[] = [...videoFrames.map((u): ChatPart => ({ type: "image_url", image_url: { url: u } })), ...shotParts];
      const evidence = [meta?.title && `Title/caption: ${meta.title}`, meta?.author && `Creator: ${meta.author}`, meta?.description && `Description: ${meta.description}`, caption && `Pasted caption: ${caption}`].filter(Boolean).join("\n");
      if (!evidence && !transcript && parts.length === 0) throw new AiError("Could not read anything from that link. Paste the caption or add a screenshot of the video.");

      const originText = origin
        ? `${origin.name}${origin.nameLocal ? ` (${origin.nameLocal})` : ""}${origin.address ? `, ${origin.address}` : ""}${origin.city ? `, ${origin.city}` : ""}`
        : city
          ? `somewhere in ${city} (no hotel or stop set for this day)`
          : "unknown (no day selected)";
      const frameNote = parts.length
        ? `Images attached, in order: ${[
            videoFrames.length ? `frame 1 = cover image${extra.length ? `, frames 2-${1 + extra.length} = video frames from partway through` : ""}` : "",
            shotParts.length ? `frames ${videoFrames.length + 1}-${parts.length} = screenshots from the traveller` : "",
          ]
            .filter(Boolean)
            .join("; ")}.`
        : "No images available.";
      parts.push({
        type: "text",
        text: [
          `Short video evidence:\n${evidence || "(no caption text)"}`,
          `Spoken transcript (${transcript ? `${transcript.lang}, ${transcript.auto ? "auto-generated, may mishear names" : "captions"}` : "unavailable"}):\n${transcript?.text ?? `(none: ${transcriptWhy})`}`,
          frameNote,
          `Traveller will start from: ${originText}`,
        ].join("\n\n"),
      });

      send({ t: "stage", id: "ai" });
      if (aiMock()) {
        for (const spot of MOCK) {
          await sleep(900);
          send({ t: "item", data: spot });
        }
        send({ t: "done", summary: "Sample result (AI_MOCK is on).", caveats: null });
        return;
      }

      const seen = new Set<string>();
      const result = await chatJsonStream({
        messages: [
          {
            role: "system",
            content: [
              "You turn a TikTok/YouTube short into concrete travel recommendations. Base the analysis on the CONTENT of the video: rely on what is said (the spoken transcript, which is auto-generated and may mishear place names) and what is shown (the frames, including signage and on-screen text) over the title or caption alone. Reply with JSON only.",
              "List every venue that is named in the transcript or visible in a frame (sign, menu, storefront, on-screen text), even if the title names none. Never guess a venue from a vibe. If nothing is identifiable, return an empty spots list and say why in caveats (for example that only the caption was available).",
              "In each spot's evidence field, name the source briefly, e.g. \"Said at 0:12: 'we are at Diandude'\", \"Sign visible in frame 2\", \"Named in the caption\". If the transcript is missing, say so in caveats and lean on the frames and caption. List each place once.",
              "Give names in English and, when the place is in a non-Latin-script country, in the local script too (useful for maps and taxi drivers).",
              `For each spot: what it is and what to order/see; price as a rough cost in the LOCAL currency as numbers (currency = ISO 4217 code, min and max, e.g. JPY 1300 to 1700 per person; max null for a single figure; per = person, group or item), plus approxBaseMin/approxBaseMax as your rough conversion into the trip base currency (${trip.base_currency}), or null if unsure; these are estimates. Use price null if there is no basis. bestTime if known.`,
              "route is how to get there from the traveller's starting point as ordered steps. Each step has a mode (walk, train for metro/rail/tram, bus, express for fast/intercity rail, taxi for taxi or ride-hailing, other), short text naming the line/route and stops, and minutes. totalMinutes is the sum, costEstimate the rough fare. These are estimates: you have no live data, so use null rather than invent exact times.",
              "Use transport that exists in that city (metro lines, buses, ride-hailing apps). If the starting point is unknown, route from the city centre instead.",
              "confidence: high = the venue name is stated; medium = strongly implied; low = a guess. Keep each field short.",
              'Shape: {"summary","spots":[{name,nameLocal,kind,category,city,recommendation,price:{currency,min,max,per,approxBaseMin,approxBaseMax}|null,bestTime,route:{totalMinutes,costEstimate,steps:[{mode,text,minutes}]},evidence,confidence}],"caveats"}. Write summary first, then spots.',
            ].join("\n"),
          },
          { role: "user", content: parts },
        ],
        schema: spotsResultSchema,
        itemSchema: spotSchema,
        arrayKey: "spots",
        name: "video_spots",
        handlers: {
          onItem: (data) => {
            const key = String((data as { name?: unknown })?.name ?? "").trim().toLowerCase();
            if (key && seen.has(key)) return;
            seen.add(key);
            send({ t: "item", data });
          },
          onProgress: (chars, thinking) => send({ t: "progress", chars, thinking }),
        },
      });
      send({ t: "done", summary: result?.summary ?? null, caveats: result?.caveats ?? null });
    },
    (e) => (e instanceof AiError ? e.message : "Something went wrong analysing that video."),
  );
}
