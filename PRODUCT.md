# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two travellers (Traveler 1 and Traveler 2) planning and taking a shared trip, currently a Fukuoka & Nagasaki trip in March 2027, based in Singapore. They plan ahead in a browser, then mostly use the app on a phone while travelling in Japan: checking today's stops, how to get between them, and what has been spent. The owner intends to open it to other travellers or groups later, so it should not hard-code this one trip or these two people.

## Product Purpose

Plan a trip from a JSON itinerary, look up real transit routes between stops, record spending at each place, and split costs fairly between travellers. Success is a day that can be planned and followed from one screen, and a trip that ends with clear balances and no spreadsheet reconciliation.

## Positioning

Combines timetable-based Japan transit routing (NAVITIME) with a per-stop itinerary and cost splitting in one place, so a place, how to get there, and what it cost live in the same record. General trip planners and expense splitters each cover only half of this.

## Operating Context

- Itineraries are imported from a JSON file (hubs, hotels, sites, restaurants, days with stops, expenses). Personal itinerary files in `data/` are git-ignored.
- Routes are timetable searches for the planned departure time, not live delay data. Each lookup returns up to three options; the app defaults to the first that uses public transport and draws the selected one on a Google map, colour-coded by mode (walk, train/tram/subway, express, bus).
- Places can be imported without coordinates and then need latitude/longitude added by hand; there is no address search.
- Money is stored per transaction in the paid currency plus the converted base currency (SGD in the sample); splits are whole cents and settlements are ordinary transactions.
- Accounts and data live in Supabase with row-level security; the app is hosted on Vercel.

## Capabilities and Constraints

- Next.js 16 App Router, Supabase (Postgres + Auth), Vercel, Google Maps JavaScript API for the map, NAVITIME Route (Totalnavi) via RapidAPI for routes.
- NAVITIME free plan: 500 calls a month, and the app refuses new calls at 450. Opening a page never calls the API; only a first lookup or "Refresh" does, and results are cached per trip for similar departure times. Google Maps is used within its free monthly allowance.
- RapidAPI and Supabase service keys stay server-side; the Google Maps key is a browser key and must be restricted by domain.
- Undecided: whether and when to make the app public, and how multi-group use would change sign-up and trip sharing.

## Brand Commitments

None confirmed. The product is named "Trip Planner" in the interface. No logo or visual identity has been fixed.

## Evidence on Hand

- A real sample itinerary: `data/fukuoka-nagasaki-2027.json` (Fukuoka & Nagasaki, 28 Feb to 8 Mar 2027, in SGD).
- Real NAVITIME responses have been exercised on Day 3 of that trip. No testimonials, user research, or analytics exist; none should be invented.

## Product Principles

1. Trustworthy routes and times come first: show real transit options per leg and make clear they are timetable searches.
2. Fair, legible cost splitting: anyone can see who owes whom, in the right currency, and settle it as a normal transaction.
3. Fast on a phone, low effort: scanning a day and adding a spend should take seconds, not forms.
4. Stay within free API limits: never let ordinary use exhaust the NAVITIME or Google quotas.
5. Built for our own trips first, but not locked to them: avoid assumptions that stop other groups from using it later.

## Accessibility & Inclusion

No specific standard has been set. Because the app is used one-handed on a phone while travelling, touch targets, legibility outdoors, and map controls that do not trap page scrolling matter in practice.
