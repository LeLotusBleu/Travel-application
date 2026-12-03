import type { TripPlan } from "./trip-from-image";

/** Canned result for AI_MOCK=true: the "Kyoto & Osaka, 4 days" demo itinerary image. Deterministic, so demos repeat exactly. */
export const DEMO_PLAN: TripPlan = {
  name: "Kyoto & Osaka, 4 days",
  startDate: "2027-11-12",
  endDate: "2027-11-15",
  timezone: "Asia/Tokyo",
  travelers: 2,
  summary: "Four days across Kyoto and Osaka for two, flying into and out of Kansai Airport.",
  places: [
    { key: "p1", kind: "hub", name: "Kansai Airport (KIX)", address: null, notes: "Arrive 11:20; depart 18:40 on day 4" },
    { key: "p2", kind: "hub", name: "Kyoto Station", address: null, notes: "Haruka Express, about 75 min, ¥3,600 per person" },
    { key: "p3", kind: "hotel", name: "Hotel Gion Seiryu", address: "Higashiyama, Kyoto", notes: "¥18,500 per night, check-in 14:30" },
    { key: "p4", kind: "site", name: "Fushimi Inari Taisha", address: null, notes: "Free entry" },
    { key: "p5", kind: "restaurant", name: "Gion Kappa Udon", address: "Gion, Kyoto", notes: "Cash only, about ¥2,400 per person" },
    { key: "p6", kind: "site", name: "Kinkaku-ji", address: null, notes: "¥500" },
    { key: "p7", kind: "site", name: "Arashiyama Bamboo Grove", address: null, notes: "Free" },
    { key: "p8", kind: "restaurant", name: "Okutan Arashiyama Soba", address: null, notes: "About ¥1,800 per person" },
    { key: "p9", kind: "site", name: "Nishiki Market", address: null, notes: null },
    { key: "p10", kind: "hotel", name: "Cross Hotel Osaka", address: "Shinsaibashi, Osaka", notes: "¥21,000 per night, early bag drop 11:30" },
    { key: "p11", kind: "site", name: "Osaka Castle", address: null, notes: "¥600" },
    { key: "p12", kind: "site", name: "Dotonbori", address: null, notes: null },
    { key: "p13", kind: "restaurant", name: "Takoyaki Juhachiban Dotonbori", address: null, notes: "About ¥2,200 per person" },
    { key: "p14", kind: "site", name: "Umeda Sky Building", address: null, notes: "¥1,500" },
  ],
  days: [
    { date: "2027-11-12", title: "Arrival & Higashiyama", city: "Kyoto", stops: [
      { ref: "p1", time: "11:20", note: "Arrive from Singapore" },
      { ref: "p2", time: "12:40", note: "Haruka Express from the airport" },
      { ref: "p3", time: "14:30", note: "Check in" },
      { ref: "p4", time: "15:30", note: "Walk the torii gates" },
      { ref: "p5", time: "19:00", note: "Dinner" },
    ] },
    { date: "2027-11-13", title: "Temples & Arashiyama", city: "Kyoto", stops: [
      { ref: "p6", time: "09:00", note: null },
      { ref: "p7", time: "11:30", note: null },
      { ref: "p8", time: "12:45", note: "Lunch" },
      { ref: "p9", time: "16:00", note: "Snacks and souvenirs" },
    ] },
    { date: "2027-11-14", title: "Osaka", city: "Osaka", stops: [
      { ref: "p10", time: "11:30", note: "Drop bags; train from Kyoto at 10:00" },
      { ref: "p11", time: "13:00", note: null },
      { ref: "p12", time: "17:30", note: null },
      { ref: "p13", time: "19:00", note: "Dinner" },
    ] },
    { date: "2027-11-15", title: "Umeda & departure", city: "Osaka", stops: [
      { ref: "p14", time: "10:30", note: null },
      { ref: "p1", time: "18:40", note: "Flight home; Nankai line at 15:30" },
    ] },
  ],
};

/** Approximate coordinates so the demo shows pins without calling Google. */
export const DEMO_PINS: Record<string, { lat: number; lng: number }> = {
  "Kansai Airport (KIX)": { lat: 34.4347, lng: 135.244 },
  "Kyoto Station": { lat: 34.9858, lng: 135.7588 },
  "Hotel Gion Seiryu": { lat: 35.0036, lng: 135.7746 },
  "Fushimi Inari Taisha": { lat: 34.9671, lng: 135.7727 },
  "Gion Kappa Udon": { lat: 35.0049, lng: 135.7753 },
  "Kinkaku-ji": { lat: 35.0394, lng: 135.7292 },
  "Arashiyama Bamboo Grove": { lat: 35.017, lng: 135.6713 },
  "Okutan Arashiyama Soba": { lat: 35.0159, lng: 135.6773 },
  "Nishiki Market": { lat: 35.005, lng: 135.7648 },
  "Cross Hotel Osaka": { lat: 34.6724, lng: 135.5002 },
  "Osaka Castle": { lat: 34.6873, lng: 135.5262 },
  Dotonbori: { lat: 34.6687, lng: 135.5013 },
  "Takoyaki Juhachiban Dotonbori": { lat: 34.6688, lng: 135.5025 },
  "Umeda Sky Building": { lat: 34.7054, lng: 135.4906 },
};
