import { describe, expect, it } from "vitest";
import { inJapan } from "../japan";

describe("inJapan", () => {
  it.each([
    ["Tokyo", 35.68, 139.76],
    ["Sapporo", 43.06, 141.35],
    ["Fukuoka", 33.59, 130.4],
    ["Nagasaki", 32.75, 129.88],
    ["Tsushima", 34.2, 129.29],
    ["Naha", 26.21, 127.68],
    ["Ishigaki", 24.34, 124.16],
  ])("accepts %s", (_n, lat, lng) => expect(inJapan(lat, lng)).toBe(true));

  it.each([
    ["Seoul", 37.57, 126.98],
    ["Busan", 35.18, 129.08],
    ["Jeju", 33.5, 126.53],
    ["Shanghai", 31.23, 121.47],
    ["Taipei", 25.03, 121.57],
    ["Singapore", 1.35, 103.82],
  ])("rejects %s", (_n, lat, lng) => expect(inJapan(lat, lng)).toBe(false));
});
