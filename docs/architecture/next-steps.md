# Next steps

Status: In progress
Last updated: 2026-12-12

## Overview

Every phase in the plan (`ascii-bouquet.md`, A to G) is built and live at
https://sadhubby.github.io/pyrrose-app/, along with cherry blossom and the
ruscus, waxflower and statice extras. This page says what comes next and
in what order. The user set the priorities (2026-12-06): **phone checks
first, then the backend as a future feature**. New flowers, extras and
shapes are optional and come after both.

The checklist itself lives in `TODO.txt`; this page holds the order and
the reasons.

## 1. Phone checks (priority)

Most people will make and open bouquets on a phone, and some of the app
can only be checked on a real one: share sheets, the clipboard, mail apps
and installing to the home screen behave differently from a desktop
browser.

**Receiving looks good.** The user opened bouquets on their phone and
reports the recipient side looks good (2026-12-06): the reveal card, the
stems growing in, orbit and touch, and tapping a flower for its meaning.

**Creating is not checked yet.** Still to do on a phone, on the live site:
- Install the creator to the home screen; it opens on `/create/`.
- Build a bouquet with touch: the live preview, orbit, pinch and
  two-finger move, and the steps below it.
- Share the picture and link to iMessage and WhatsApp; does the text
  survive?
- The link is on the clipboard after sharing (iOS Safari may refuse).
- "Email it" opens the mail app with the subject and link.
- An app that refuses the shared picture shows "Tap share again to send
  just the link", and the second tap sends the link.
- Paste a link in a chat: the preview card shows its picture.

Anything found here is fixed before new features.

## 2. The backend (future feature)

Today the link carries the whole bouquet, so Pyrrose needs no server: no
notes are stored anywhere, and there's no email form to abuse. A backend
is worth building only when one of these is wanted:
- **Short links**, instead of the long `/b/#1.…` ones.
- **Emails sent by Pyrrose** itself, with the coloured ASCII bouquet in
  the email, instead of "Email it" opening the sender's own mail app.
- **Per-bouquet preview cards** ("A bouquet from Sam" with that bouquet's
  picture) when a link is pasted in a chat.
- **A custom domain.** Moving changes the address of links already sent,
  so it's best decided together with the backend.

The design is already written in `ascii-bouquet.md` ("Backend (Supabase +
Resend)"): migration 0002 with the privacy fix (no anonymous listing of
bouquets; reads only by exact slug through `get_bouquet`), the
`send-bouquet` edge function with Turnstile and rate limits, and email
through Resend. Done when a real email arrives with the ASCII snapshot and
a working link, and anonymous users can't list bouquets.

Costs to weigh before starting: it stores private notes, it needs a
verified sending domain and API keys, and an open email form needs abuse
protection.

## 3. Optional, any time

From `docs/guides/bouquet-research.md`, none of them needed:
- **Shapes:** nosegay (a tight round bunch, the smallest piece), pomander
  (a ball hung from a ribbon), arm sheaf (long stems carried in the arm).
  New shapes don't move bouquets already sent.
- **Fillers and greenery:** chamomile, mini carnations, spray roses,
  leatherleaf. Each follows `docs/guides/adding-an-extra.md`.

## 4. CI, site health and analytics (practice)

Planned 2026-12-10 in [ci-health-analytics.md](ci-health-analytics.md)
for CI/CD practice; it can run alongside the phone checks. Done by
2026-12-12: checks on every PR, browser tests, a live-site check after
each deploy and daily, speed and size reports, and rollback by hand.
Left: Phase 5, cookieless analytics that never send the note (needs a
GoatCounter account). Release notes (Task 6.2) were skipped.

## Decisions

- Phone checks come before anything new, and creating is the part left
  to check (receiving looks good on the user's phone).
- The backend stays a future feature, built only when short links, emails
  from Pyrrose or per-bouquet previews are wanted.
- New flowers, extras and shapes are optional and don't block either.
