---
version: 1
slug: "components-itineraryview-tsx"
primary_target: "components/ItineraryView.tsx"
related_targets: ["components/MapView.tsx","app/trips/[id]/page.tsx"]
---

# Surface brief: trip itinerary page

Mode: Operate. Scope: the phone-led itinerary page (day strip, timeline, map access) and the shared header/trip title it sits under. Desktop keeps the two-column list-plus-sticky-map layout.

Audience and job: two travellers on phones in Japan, outdoors, one-handed, checking today's stops and how to get between them; secondary planning in a browser. Success: know where next, how to get there and when to leave without scrolling or tapping.

Constraints: code-led build; NAVITIME and quota logic, the Google Maps component behaviour and finances are untouched; text at least 14px (secondary 13px); touch targets at least 44px; Japanese place names via a new name_ja field.

Unresolved: Japanese names for imported itineraries (the JSON import does not carry name_ja yet).

## Direction contract

THESIS: The day is one station-sign line: each stop a numbered roundel, each leg a coloured segment of its transit mode, the next stop a signal-yellow panel. Refuses the stack of identical white cards with five buttons each.

OWN-WORLD: Cool white ground, deep signage ink, signage blue, signal yellow reserved for "next/now"; transit mode colours (walk grey, train/tram blue, express red, bus green) are the line colours. Workhorse UI sans with a Japanese-capable fallback stack, large sizes, tabular numerals. Numbered roundels with a thick ring, bilingual two-line place names (English over Japanese).

STORY: A traveller opens the app on the day of travel and sees today's timeline with the next stop marked, reads the route to it, taps Add spend, and can open the map in one tap. They believe the times and the route because saved/fresh and timetable-not-live are stated plainly.

FIRST VIEWPORT: Phone 390x844. Sticky ink header; compact day strip with today marked; day title; the timeline begins immediately: roundel column on the left, time/name/Japanese name/spend on the right, leg segments between stops showing the selected route's summary. The next stop is a signal-yellow panel. A bottom bar offers the map; the primary action per stop is Add spend.

FORM: Station Signage, position 3 of my grounded list (degraded roll, no challengers). seed:3ea3e5281885cfa8

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
