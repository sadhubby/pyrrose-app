# Small known issues (fixes)

Status: Draft
Last updated: 2026-12-05

## Overview

Seven small problems were noticed in Phases E and F and listed in
`TODO.txt`. None of them blocks sending a bouquet, but a few would be felt
on a phone: a stutter on the send step, a share button that stays off,
a fallback that can never open the share sheet, an empty strip of screen,
and a music player that loads while the stems grow in. The user asked to
fix all of them (2026-12-05) and approved the fixes below.

## Goals, non-goals, anti-goals

Goals:
- The send step stays smooth while the picture is drawn.
- "share" always does something useful, picture or not.
- The recipient page uses its space well with no note, and the assembly
  isn't slowed by Spotify.
- `npm audit` is clean, if that doesn't break the build.

Non-goals:
- Changing how the picture or the pages look.
- The phone checks in `TODO.txt` (the user's).

Anti-goals:
- A share flow that ever needs two share sheets from one tap.
- The bouquet jumping under the finger when a flower is tapped.

## Approaches

For the stutter (the only issue with a real choice):
1. **Draw the picture in a background worker** with an `OffscreenCanvas`,
   falling back to the page where that's missing (chosen). The engine is
   DOM-free and the picture's font is the system monospace, which a worker
   can use. The worker's memory goes when it closes, which also fixes the
   cache issue.
2. Defer the drawing to an idle moment. Moves the stutter instead of
   removing it. Rejected.
3. Draw in small slices across frames. The work is one big build and
   render; slicing it means reworking the engine. Rejected.

For the audit warnings, `npm audit fix --force` would downgrade
vite-plugin-pwa (2.0 → 1.1); rejected in favour of npm `overrides`.

## The design

1. **Picture in a worker.** `bouquetPicture` gains a worker path: a module
   worker builds the bouquet and draws onto an `OffscreenCanvas`, then
   returns the PNG. Where `Worker` or `OffscreenCanvas` (with 2D) is
   missing, it draws on the page as now. The worker is closed after each
   picture.
2. **No leftover high-detail cache.** Follows from 1: the worker's caches
   go with it. On the fallback path the caches stay as now.
3. **"share" without a picture.** If the picture fails, "share" is enabled
   once the link exists and shares the link with its text.
4. **Refused picture.** If the share sheet refuses the picture (anything
   but the user cancelling), nothing else is shared in that tap. The page
   says "That app didn't take the picture. Tap share again to send just
   the link.", and the next tap shares the link only. The decision of what
   "share" sends is a small pure function so it can be tested.
5. **No note on phones.** When the bouquet has no note and no song, the
   panel under the bouquet on phones gets a shorter fixed height that still
   fits a flower's strip. It stays fixed, so tapping a flower never resizes
   the canvas.
6. **Spotify after the assembly.** The player's space is kept from the
   start (its height, 152 px), and the iframe is added when the assembly
   ends (or straight away with reduced motion).
7. **Audit.** npm `overrides` force patched `glob` (≥ 14.0.6) and
   `minimatch` (≥ 11.0.8) under workbox-build. If the build or the service
   worker's precache list breaks, the overrides are dropped and the reason
   recorded in `TODO.txt` (build-time only; nothing ships to visitors).

## Left to the builder

- The worker's file name and message format.
- The exact phone panel height for the no-note case.
- How the fallback is detected (feature test).
