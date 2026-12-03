import { describe, expect, it } from "vitest";
import { addDays, buildDraftPrompt, buildReadPrompt, cleanDescription, defaultStartDate, MAX_TEXT_CHARS, sourceNoteFor, weekdayOf } from "../ai/trip-prompt";
import { buildImportPayload, parseItinerary } from "../import";
import { DEMO_PLAN } from "../ai/demo-plan";
import { planToItinerary } from "../ai/trip-from-image";

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("names the weekday", () => {
    expect(weekdayOf("2026-12-03")).toBe("Thursday");
  });
  it("starts about five weeks out, on a Friday", () => {
    const start = defaultStartDate("2026-12-03");
    expect(start).toBe("2027-01-08");
    expect(weekdayOf(start)).toBe("Friday");
    for (const today of ["2026-01-01", "2026-06-15", "2026-12-31"]) {
      const s = defaultStartDate(today);
      const gap = (Date.parse(s) - Date.parse(today)) / 86_400_000;
      expect(gap).toBeGreaterThanOrEqual(35);
      expect(gap).toBeLessThan(42);
      expect(weekdayOf(s)).toBe("Friday");
    }
  });
});

describe("cleanDescription", () => {
  it("trims and accepts normal text", () => {
    expect(cleanDescription("  3 days in Kyoto \r\n\r\n\r\n\r\nramen ")).toEqual({ text: "3 days in Kyoto \n\nramen", error: null });
  });
  it("rejects empty, non-string and over-long text", () => {
    expect(cleanDescription("   ").error).toMatch(/describe/i);
    expect(cleanDescription(null).error).toMatch(/describe/i);
    expect(cleanDescription("x".repeat(MAX_TEXT_CHARS)).error).toBeNull();
    expect(cleanDescription("x".repeat(MAX_TEXT_CHARS + 1)).error).toMatch(/too long/);
  });
});

describe("prompts", () => {
  const p = buildDraftPrompt("2026-12-03");
  it("tells the model it is drafting, with today's date and the default start", () => {
    expect(p).toMatch(/DRAFT/);
    expect(p).toContain("Today is 2026-12-03 (Thursday)");
    expect(p).toContain("2027-01-08 (Friday)");
    expect(p).toMatch(/4 days/);
    expect(p).toMatch(/3 to 6 stops/);
    expect(p).toMatch(/NEVER invent prices/);
    expect(p).toMatch(/hotel/);
  });
  it("keeps the reading prompt strict about copying", () => {
    expect(buildReadPrompt()).toMatch(/never invent/);
  });
});

describe("sourceNote", () => {
  it("says AI drafted it from the description", () => {
    expect(sourceNoteFor("text", "Three days.")).toMatch(/^Drafted by AI from your description/);
    expect(sourceNoteFor("image", "Three days.")).toMatch(/^Created from an uploaded image/);
  });
  it("lands on the imported trip", () => {
    const it = planToItinerary(DEMO_PLAN, "SGD", "text");
    expect(it.trip.sourceNote).toMatch(/Drafted by AI/);
    expect(() => buildImportPayload(parseItinerary(it))).not.toThrow();
  });
});
