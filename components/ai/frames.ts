/**
 * Client-side video -> JPEG frame extraction for the vision model.
 *
 * A traveller picks a video they saved (TikTok / Reel / Short as mp4, mov,
 * webm...). We decode it locally in a hidden <video>, grab a handful of frames
 * with a canvas and hand back small JPEG Files. The video itself is never
 * uploaded. Browser-only: call from event handlers / effects, never during SSR.
 *
 * Known limits:
 *  - Decoding depends on the browser's codecs. HEVC .mov often fails outside
 *    Safari (videoWidth stays 0) and we surface a plain-language error.
 *  - iOS Safari can be slow or imprecise when seeking; each seek has a timeout
 *    and long, high-bitrate files may fail to seek in time.
 */

/** Largest video we will try to decode (guards phone memory). */
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024;

/** Soft cap for one encoded frame. */
const MAX_FRAME_BYTES = 400 * 1024;
const METADATA_TIMEOUT_MS = 15_000;
const SEEK_TIMEOUT_MS = 8_000;
/** Mean luminance (0-255) under which a frame counts as "black". */
const BLACK_LUMA = 8;
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i;

export type FrameResult = {
  frames: File[];
  durationSec: number;
  width: number;
  height: number;
};

export type ExtractOptions = {
  /** Frames to extract, clamped to 1..8 (default 6). */
  count?: number;
  /** Long-edge size in px, aspect preserved (default 960). */
  maxEdge?: number;
  /** Starting JPEG quality 0..1 (default 0.82). */
  quality?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

type Canvas2D = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

/** True when the file looks like a video by MIME type or extension. */
export function isVideoFile(f: File): boolean {
  return f.type.startsWith("video/") || VIDEO_EXT.test(f.name);
}

/** Object URLs for showing frames in a filmstrip. The caller must revoke them. */
export function frameObjectUrls(frames: File[]): string[] {
  return frames.map((f) => URL.createObjectURL(f));
}

function abortError(): DOMException {
  return new DOMException("Video processing was cancelled.", "AbortError");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

/**
 * Resolve when `ok` reports true after `event` fires on the video (or right
 * away if it is already true). Rejects on the media error event, timeout or abort.
 */
function waitForVideo(
  video: HTMLVideoElement,
  event: string,
  timeoutMs: number,
  timeoutMessage: string,
  signal?: AbortSignal,
  ready?: () => boolean,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (ready?.()) {
      resolve();
      return;
    }
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(
        new Error(
          "This browser can't read that video. Try a screenshot instead or re-save it as MP4 (H.264).",
        ),
      );
    };
    const onAbort = () => {
      cleanup();
      reject(abortError());
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    video.addEventListener(event, onEvent);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort);
  });
}

/** Seek and wait for the frame to be ready to draw. */
async function seekTo(
  video: HTMLVideoElement,
  time: number,
  signal?: AbortSignal,
): Promise<void> {
  // Attach the listener (inside waitForVideo) before assigning currentTime.
  const done = waitForVideo(
    video,
    "seeked",
    SEEK_TIMEOUT_MS,
    "The video took too long to seek. Try a shorter clip or a screenshot instead.",
    signal,
  );
  video.currentTime = time;
  await done;
}

function makeCanvas(w: number, h: number): Canvas2D {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function get2d(c: Canvas2D, willRead = false): Ctx2D {
  const ctx = (c as HTMLCanvasElement).getContext("2d", {
    willReadFrequently: willRead,
  }) as Ctx2D | null;
  if (!ctx) throw new Error("Couldn't prepare an image canvas in this browser.");
  return ctx;
}

async function canvasToJpeg(c: Canvas2D, quality: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== "undefined" && c instanceof OffscreenCanvas) {
    return c.convertToBlob({ type: "image/jpeg", quality });
  }
  const el = c as HTMLCanvasElement;
  return new Promise<Blob>((resolve, reject) => {
    el.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Couldn't encode a frame as JPEG."))),
      "image/jpeg",
      quality,
    );
  });
}

/** Mean luminance (0-255) of the current video frame, sampled on a tiny canvas. */
function averageLuma(video: HTMLVideoElement, ctx: Ctx2D): number {
  const size = 16;
  ctx.drawImage(video, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  return sum / (size * size);
}

/** Encode, lowering quality (then size once) until the frame fits the budget. */
async function encodeUnderBudget(
  video: HTMLVideoElement,
  w: number,
  h: number,
  startQuality: number,
): Promise<Blob> {
  let width = w;
  let height = h;
  let blob: Blob | null = null;
  for (let pass = 0; pass < 2; pass++) {
    const canvas = makeCanvas(width, height);
    get2d(canvas).drawImage(video, 0, 0, width, height);
    const top = Math.min(1, Math.max(0.6, startQuality));
    const steps = [top, top - 0.08, top - 0.16, 0.6]
      .map((q) => Math.max(0.6, q))
      .filter((q, i, a) => a.indexOf(q) === i);
    for (const q of steps) {
      blob = await canvasToJpeg(canvas, q);
      if (blob.size <= MAX_FRAME_BYTES) return blob;
    }
    // Still too big at the lowest quality: shrink the image once and retry.
    width = Math.max(1, Math.round(width * 0.8));
    height = Math.max(1, Math.round(height * 0.8));
  }
  return blob as Blob;
}

/** Centres of `count` equal slices of the duration (midpoint for clips < 2s). */
function pickTimestamps(duration: number, count: number): number[] {
  if (duration < 2 || count === 1) return [duration / 2];
  const slice = duration / count;
  return Array.from({ length: count }, (_, i) => slice * (i + 0.5));
}

/**
 * Extract up to `count` JPEG frames from a local video file.
 * Rejects with a plain-language Error, or a DOMException named AbortError.
 */
export async function extractFrames(
  file: File,
  opts: ExtractOptions = {},
): Promise<FrameResult> {
  const count = Math.min(8, Math.max(1, Math.round(opts.count ?? 6)));
  const maxEdge = Math.max(64, opts.maxEdge ?? 960);
  const quality = opts.quality ?? 0.82;
  const { signal, onProgress } = opts;

  throwIfAborted(signal);
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(
      `That video is too large (over ${Math.round(MAX_VIDEO_BYTES / 1024 / 1024)} MB). Trim it or use a screenshot instead.`,
    );
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("playsinline", "");
    video.style.cssText =
      "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(video);

    const meta = waitForVideo(
      video,
      "loadedmetadata",
      METADATA_TIMEOUT_MS,
      "Timed out reading the video. Try a shorter clip or a screenshot instead.",
      signal,
    );
    video.src = url;
    video.load();
    await meta;

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(
        "Couldn't work out how long that video is. Try a screenshot instead or re-save it as MP4 (H.264).",
      );
    }
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error(
        "This browser can't decode that video (often an HEVC .mov). Try a screenshot instead or re-save it as MP4 (H.264).",
      );
    }

    // Keep aspect ratio (portrait stays portrait); never upscale.
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const outW = Math.max(1, Math.round(video.videoWidth * scale));
    const outH = Math.max(1, Math.round(video.videoHeight * scale));

    const probe = makeCanvas(16, 16);
    const probeCtx = get2d(probe, true);

    const times = pickTimestamps(duration, count);
    const shots: { blob: Blob; luma: number }[] = [];

    for (let i = 0; i < times.length; i++) {
      throwIfAborted(signal);
      await seekTo(video, Math.min(times[i], Math.max(0, duration - 0.05)), signal);
      throwIfAborted(signal);
      const luma = averageLuma(video, probeCtx);
      const blob = await encodeUnderBudget(video, outW, outH, quality);
      shots.push({ blob, luma });
      onProgress?.(i + 1, times.length);
    }

    // Drop near-black frames unless that would leave fewer than 2.
    const bright = shots.filter((s) => s.luma >= BLACK_LUMA);
    const kept = bright.length >= 2 || shots.length < 2 ? bright : shots;
    const chosen = kept.length > 0 ? kept : shots;

    const frames = chosen.map(
      (s, i) => new File([s.blob], `frame-${i + 1}.jpg`, { type: "image/jpeg" }),
    );
    return { frames, durationSec: duration, width: outW, height: outH };
  } finally {
    video.removeAttribute("src");
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}
