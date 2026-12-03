import { describe, expect, it } from "vitest";
import { extractCaptionTracks, json3ToText, pickTrack, youtubeVideoId } from "../ai/youtube";

const player = {
  captions: {
    playerCaptionsTracklistRenderer: {
      captionTracks: [
        { baseUrl: "https://www.youtube.com/api/timedtext?v=a&lang=ja", languageCode: "ja", kind: "asr", name: { simpleText: "Japanese (auto-generated)" } },
        { baseUrl: "https://www.youtube.com/api/timedtext?v=a&lang=en", languageCode: "en", kind: "asr", name: { runs: [{ text: "English (auto-generated)" }] } },
        { baseUrl: "https://www.youtube.com/api/timedtext?v=a&lang=en-manual", languageCode: "en", name: { simpleText: "English" } },
      ],
    },
  },
  note: 'a "} brace',
};
const html = `<html><script>var ytInitialPlayerResponse = ${JSON.stringify(player)};var meta = {};</script></html>`;

describe("youtubeVideoId", () => {
  it("reads shorts, watch and youtu.be links", () => {
    expect(youtubeVideoId("https://www.youtube.com/shorts/-Ent6Rsq9HE?feature=share")).toBe("-Ent6Rsq9HE");
    expect(youtubeVideoId("https://www.youtube.com/watch?v=3POZNIO-oYk&t=3")).toBe("3POZNIO-oYk");
    expect(youtubeVideoId("https://youtu.be/LurEh7gw6ZE")).toBe("LurEh7gw6ZE");
  });
  it("rejects other hosts and junk", () => {
    expect(youtubeVideoId("https://evil.com/shorts/-Ent6Rsq9HE")).toBeNull();
    expect(youtubeVideoId("nope")).toBeNull();
  });
});

describe("extractCaptionTracks / pickTrack", () => {
  it("parses tracks out of the embedded player response", () => {
    const tracks = extractCaptionTracks(html);
    expect(tracks).toHaveLength(3);
    expect(tracks[0]).toMatchObject({ languageCode: "ja", auto: true, name: "Japanese (auto-generated)" });
    expect(tracks[1].name).toBe("English (auto-generated)");
  });
  it("prefers manual English, then auto English, then anything", () => {
    const tracks = extractCaptionTracks(html);
    expect(pickTrack(tracks)?.baseUrl).toContain("en-manual");
    expect(pickTrack(tracks.slice(0, 2))?.languageCode).toBe("en");
    expect(pickTrack(tracks.slice(0, 1))?.languageCode).toBe("ja");
    expect(pickTrack([])).toBeNull();
  });
  it("returns [] without captions or with garbage", () => {
    expect(extractCaptionTracks("<html></html>")).toEqual([]);
    expect(extractCaptionTracks("ytInitialPlayerResponse = {broken")).toEqual([]);
    expect(extractCaptionTracks('ytInitialPlayerResponse = {"videoDetails":{}}')).toEqual([]);
  });
});

describe("json3ToText", () => {
  const json = {
    events: [
      { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: "welcome to" }, { utf8: " tokyo" }] },
      { tStartMs: 2000, segs: [{ utf8: "\n" }] },
      { tStartMs: 3000, segs: [{ utf8: "this is ramen\nhayashida" }] },
      { tStartMs: 12_000, segs: [{ utf8: "order the tonkotsu" }] },
      { tStartMs: 75_000, segs: [{ utf8: "bye" }] },
      { tStartMs: 76_000 },
    ],
  };
  it("joins segments into coarse timestamped lines", () => {
    expect(json3ToText(json)).toEqual({ text: "[00:00] welcome to tokyo this is ramen hayashida\n[00:12] order the tonkotsu\n[01:15] bye", lines: 3 });
  });
  it("caps the length", () => {
    expect(json3ToText(json, 60)?.lines).toBe(1);
  });
  it("returns null when there is no speech", () => {
    expect(json3ToText({ events: [{ tStartMs: 0 }] })).toBeNull();
    expect(json3ToText(null)).toBeNull();
    expect(json3ToText({})).toBeNull();
  });
});
