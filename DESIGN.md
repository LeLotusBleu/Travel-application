---
name: Trip Planner
description: A day laid out as one station-signage line: numbered roundels, mode-coloured legs, and a signal-yellow Next stop.
colors:
  ground: "#f4f7f9"
  panel: "#ffffff"
  ink: "#0f1b2a"
  ink-soft: "#3a4a5c"
  rule: "#c9d3dc"
  sign: "#0a5a9c"
  sign-deep: "#08457a"
  signal: "#f5c400"
  alert: "#b3261e"
  mode-walk: "#78716c"
  mode-train: "#2563eb"
  mode-express: "#dc2626"
  mode-bus: "#16a34a"
typography:
  title:
    fontFamily: "Geist, Hiragino Kaku Gothic ProN, Hiragino Sans, Yu Gothic UI, Yu Gothic, Meiryo, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.45
    letterSpacing: "-0.025em"
  stop-name:
    fontFamily: "Geist, Hiragino Kaku Gothic ProN, Hiragino Sans, Yu Gothic UI, Yu Gothic, Meiryo, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.375
  body:
    fontFamily: "Geist, Hiragino Kaku Gothic ProN, Hiragino Sans, Yu Gothic UI, Yu Gothic, Meiryo, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Geist, Hiragino Kaku Gothic ProN, Hiragino Sans, Yu Gothic UI, Yu Gothic, Meiryo, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.45
  japanese:
    fontFamily: "Hiragino Kaku Gothic ProN, Hiragino Sans, Yu Gothic UI, Yu Gothic, Meiryo, Noto Sans JP, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0.02em"
rounded:
  sm: "4px"
  lg: "8px"
  xl: "12px"
  sheet: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  touch: "44px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.sign-deep}"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
    height: "44px"
  field:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "44px"
  day-tab:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "6px 12px"
    height: "64px"
  day-tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
  day-today-badge:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
  roundel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "44px"
  roundel-next:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ink}"
  roundel-selected:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.panel}"
  stop-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "12px"
  stop-card-next:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ink}"
  app-header:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    typography: "{typography.stop-name}"
    padding: "8px 16px"
  trip-tab-active:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    height: "44px"
    padding: "0 16px"
---

# Design System: Trip Planner

## Overview

**Creative North Star: "Station Signage"**

A day is read the way a platform sign is read: one continuous line, numbered roundels for stops, coloured segments for the legs between them, and a single signal-yellow panel marking where to go next. The ground is a cool white, text is deep signage ink, and signage blue (`sign`) is the only interactive accent. Sizes are large and tabular, because the reader is outdoors, one-handed, on a phone in Japan.

Density is low-chrome and high-legibility: text is 14px at its smallest in running UI, controls are at least 44px tall, and one primary action per stop (Add spend) carries the ink fill while everything else is a quiet outlined button. Colour has jobs: signal yellow means next, the four mode colours mean how you travel, alert red means something needs checking. Nothing is decorative.

Desktop keeps the same language in two columns: the timeline on the left, a sticky map on the right. On phones the map is a bottom sheet opened from a fixed bar.

**Key Characteristics:**
- Cool white ground, ink header, signage blue interactive accent.
- Numbered roundels with a thick ring on a 6px vertical rail.
- Transit mode colours are the line colours, shared by timeline rails, leg swatches, colour key and map polylines.
- Bilingual place names: English over Japanese, the Japanese on its own `lang="ja"` line.
- Flat surfaces, hairline `rule` borders, shadows only on floating layers.

## Colors

A cool, near-monochrome signage palette with one warm signal and four transit hues.

### Primary
- **Signage Blue** (#0a5a9c): focus ring, selected stop roundel and ring, links and option counts ("3 options"), active trip-tab underline, caret and form accent.
- **Deep Signage Blue** (#08457a): hover fill of the primary button only.

### Secondary
- **Signal Yellow** (#f5c400): reserved for "next / now": the Next stop card and its roundel, the Next badge, the Today badge on the day strip, text selection, and the map-bar dot. Nothing else is yellow.

### Neutral
- **Cool Ground** (#f4f7f9): page background.
- **Panel White** (#ffffff): cards, fields, secondary buttons, bottom bar and sheet.
- **Signage Ink** (#0f1b2a): body text, header, primary button, active day tab, roundel rings.
- **Soft Ink** (#3a4a5c): secondary text, notes, timetable disclaimers.
- **Rule Grey** (#c9d3dc): hairline borders, the stop rail, dividers, scrollbar thumb.
- **Alert Red** (#b3261e): errors, "approx. pin", "no pin yet", arrives-after-planned warning, destructive confirm state.

### Transit modes
- **Walk Grey** (#78716c): walk legs, always drawn dotted.
- **Train Blue** (#2563eb): local and rapid train, tram, subway.
- **Express Red** (#dc2626): express, limited express, Shinkansen, sleeper; all one red.
- **Bus Green** (#16a34a): ordinary and highway bus.

### Named Rules
**The Next-Only Yellow Rule.** Signal yellow appears only for the next stop and today. If a second thing wants to be yellow, it is not the next stop.

**The Mode Is Colour Rule.** A leg's colour comes from its mode via one shared mapping (`colourFor`). Express, limited express and Shinkansen share red; do not add a hue per service class. Walking is dotted grey, never solid.

**The Two Reds Rule.** Express Red marks a mode; Alert Red marks a problem. Never swap them.

## Typography

**Display / Body Font:** Geist (with Hiragino Kaku Gothic ProN, Hiragino Sans, Yu Gothic UI, Yu Gothic, Meiryo, system-ui)
**Japanese:** any `:lang(ja)` text switches to the Japanese-first stack with 0.02em tracking.
**Mono:** Geist Mono is loaded but not used by the shipped UI.

**Character:** A workhorse UI sans with a Japanese-capable fallback, set large, with tabular numerals everywhere (`font-variant-numeric: tabular-nums` on body) so times, minutes and yen align.

### Hierarchy
- **Title** (600, 20px, tight tracking): day heading, "Day 3 · Title".
- **Stop name** (600, 18px, 1.375): time + English place name on each stop; also the header wordmark.
- **Body** (400, 16px, 1.45): notes, route summary, form text, the Japanese place name.
- **Label** (600, 14px): buttons, day tab text, trip-tab text at 16px, secondary lines, timetable disclaimers (400, 14px).
- **Roundel numeral** (700, 16px): stop number.

### Named Rules
**The Two-Line Name Rule.** English place name first, Japanese name beneath on its own line in `lang="ja"`; Japanese line names in route legs also sit on their own line.

**The Floor Rule.** Running text is 14px or larger. The 12px bold Next and Today badges are the only exception and are carried as a defect, not a size to reuse.

## Layout

Single column on phones (390px reference) inside 16px gutters; below 1024px a fixed bottom bar offers the map and the page reserves 6rem of bottom padding. At 1024px and up the page becomes two equal columns (timeline | sticky map at `top-20`) inside a `max-w-7xl` container, with no bottom bar.

The timeline is a two-column grid: a 2.75rem (44px) rail column holding roundels and leg rails, and the content column, 12px apart. Vertical rhythm is a 4px base: 8px inside rows, 12px card padding, 16px between blocks, 20px between page sections. The day strip is a horizontally scrolling row of 64px-tall tabs that bleeds to the screen edge. Every control is at least 44px tall.

## Elevation & Depth

Flat by default: depth comes from the `rule` hairline border on white panels against the cool ground, and from fill (ink header, yellow Next card). The selected stop swaps its border for a 2px signage-blue ring.

### Shadow Vocabulary
- **Error toast** (`shadow-md`, Tailwind default): the sticky error banner only.
- **Map sheet** (`box-shadow: 0 -8px 24px rgba(15,27,42,0.2)`): mobile map sheet, over an `ink/50` scrim.
- The bottom map bar is `panel/95` with a backdrop blur and a top hairline, no shadow.

### Named Rules
**The Flat-Until-Floating Rule.** Only layers that float above the page (toast, sheet) cast a shadow. Cards never do.

## Shapes

Soft but not bubbly. Controls and option rows are 8px (`rounded-lg`); cards, day tabs and dashed empty states are 12px; the bottom sheet is 16px on its top corners; roundels are full circles with a 4px ring; badges are 4px. The rail is a 6px bar; leg swatches are 20x6px bars with 2px rounding. Dashed `rule` borders mark places where content can be added or is missing.

## Components

### Buttons
- **Primary:** ink fill, white 14px semibold label, 8px radius, 44px min height, 16px side padding; hover shifts to deep signage blue. One per stop ("Add spend"); also Save, Add place and the mobile "Map" bar.
- **Secondary:** white fill, `rule` border, ink label, 8px radius, 44px min height; hover darkens the border to soft ink.
- **Confirm-destructive:** the secondary button turns alert-red border and text, and its label changes ("Tap again to remove"); it resets after 4 seconds.
- **Focus:** 3px signage-blue outline, 2px offset, on every focusable element.

### Day strip
Horizontal tablist of 64px-tall, 12px-radius tabs with a 2px border. Inactive: white with `rule` border. Active: ink fill, white text. A yellow Today badge sits beside "Day n". Left/right arrows move between days.

### Stop roundel and card (signature)
A 44px circle with a 4px ring in ink, numbered. White at rest; signal-yellow fill for the next stop; signage-blue fill when selected. The card beside it is a 12px-radius white panel with a `rule` border (yellow fill with ink text when Next, signage-blue ring when selected), time and English name, the Japanese name beneath, spend on the right, notes, then Add spend and More.

### Leg rail and route summary (signature)
Between stops the rail column draws one 6px-wide segment per leg, sized by minutes, in the leg's mode colour (walk is a dotted grey; with no route yet, a dashed `rule` rail). Beside it, the route headline reads "depart → arrive · minutes · yen" in 16px semibold tabular figures, followed by one ground-level line per leg: a 20x6px colour swatch, mode and minutes, then the Japanese line name on its own line. Below, a 14px soft-ink line states saved or fetched, "timetable", transfers and an options toggle in signage blue. Expanded options are 8px-radius 2px-bordered rows with a proportional colour bar and a colour key.

### Inputs / Fields
White fill, `rule` border, 8px radius, 44px min height, 16px text, soft-ink placeholder. Focus uses the global signage-blue outline; caret and checkbox accent are signage blue. Errors are inline alert-red 16px medium text with `role="alert"`.

### Navigation
- **App header:** sticky ink bar, white 18px semibold wordmark on the left, ghost sign-out button (white 30% border) on the right.
- **Trip tabs:** text tabs with a 1px `rule` underline track; active tab has a 4px signage-blue underline and ink semibold text, inactive is soft ink.
- **Mobile map bar:** fixed bottom, white 95% with blur, a full-width primary button led by a small yellow dot.

## Do's and Don'ts

### Do:
- **Do** use ink for the single primary action per stop and for the active day tab; use signage blue for selection, focus and links.
- **Do** colour any new route or map element from the shared mode mapping: walk dotted grey, train blue, express red, bus green.
- **Do** keep every touch target at 44px or taller and running text at 14px or larger.
- **Do** put the Japanese name on its own line under the English one, in `lang="ja"`.
- **Do** keep times, minutes and yen in tabular numerals.

### Don't:
- **Don't** use signal yellow for anything but next/now (Next stop, Today, selection highlight).
- **Don't** give express, limited express and Shinkansen separate colours.
- **Don't** stack identical white cards with five buttons each; one primary action, the rest behind More.
- **Don't** add shadows to cards; shadows belong to floating layers only.
- **Don't** use Alert Red as a mode colour or Express Red as an error colour.
