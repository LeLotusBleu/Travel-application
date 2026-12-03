/**
 * Where the app works. Transit routes come from NAVITIME, which only covers Japan, so places elsewhere
 * (e.g. Korea) are refused. These are coarse boxes around Japan's islands, not borders: they are drawn
 * to keep Busan (129.0E) and Jeju (126.5E) out while keeping Tsushima and Kyushu in.
 */
const BOXES: [south: number, north: number, west: number, east: number][] = [
  [30.9, 34.8, 128.5, 132.5], // Kyushu, Tsushima, Goto
  [33.0, 45.6, 129.7, 146.0], // Honshu, Shikoku, Hokkaido
  [24.0, 30.9, 122.9, 131.5], // Okinawa and the Ryukyu / Amami islands
  [23.5, 28.0, 141.0, 142.5], // Ogasawara
];

export function inJapan(lat: number, lng: number): boolean {
  return BOXES.some(([s, n, w, e]) => lat >= s && lat <= n && lng >= w && lng <= e);
}

export const JAPAN_ONLY = "JapanGoGo only supports places in Japan.";
