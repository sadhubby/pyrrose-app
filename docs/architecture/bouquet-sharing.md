# Sharing a bouquet (Phase F)

Status: Complete
Last updated: 2026-12-05

## Overview

The creator's send step makes a link that holds the whole bouquet. Today
the sender can copy it or share it from a phone, so it arrives as a long
bare link. This phase makes it arrive as **a picture of their bouquet with
the link**: what the recipient sees in iMessage, WhatsApp or an email
before they tap anything.

Phase F is done when a bouquet shared from a phone arrives as its picture
plus a working link, a computer can save the picture and copy the link,
"Email it" opens the sender's mail app with the link written in, and a bare
pasted link shows a preview card.

## Goals, non-goals, anti-goals

Goals:
- The recipient sees *this* bouquet before opening anything.
- One tap on a phone sends the picture and the link together.
- It works with no server: everything is made in the sender's browser.

Non-goals:
- A preview card that shows each bouquet, or "from Sam". Chat apps fetch
  the page without running its code and never see the part of the link
  after `#`, so this needs the backend in "Later".
- Sending email from Pyrrose. "Email it" only opens the sender's own mail
  app.
- Attaching the picture to the email. Mail links can't carry files.

Anti-goals:
- The note showing anywhere outside the link. The picture and the email
  text never include the message.
- The link going missing. If an app drops the text that comes with a
  picture, the sender must still have the link to paste.

## Approaches

1. **One share button sends the picture and the link** (chosen). On
   phones the share sheet gets the PNG plus the link as text. Most apps
   deliver both; some (WhatsApp on Android, a few others) drop the text
   when a file comes along, so the link is also copied and the step says
   so. Computers can't share files, so they get "save picture" and "copy
   link".
2. **The link inside the picture as a QR code.** One object, nothing
   lost, but nobody scans a code on the phone it's already on, and it
   clutters the picture. Rejected.
3. **Only a fixed preview card.** Cheap, but every link shows the same
   picture, not their bouquet. Kept only as a safety net next to 1.

## The picture

As settled with the sample on 2026-12-05:

```
┌──────────────────────────┐ 1080 × 1080
│    A bouquet from Sam    │ title, cream #f0e4ce, 600 weight, monospace
│                          │
│   (the bouquet in its    │ coloured characters, same engine and
│   coloured characters)   │ palette as the page, dark #14110f ground
│                          │
│         pyrrose          │ footer, faint #7d7266, monospace
└──────────────────────────┘
```

- **Square PNG, 1080 × 1080**, the page's dark background.
- **Title:** "A bouquet from <from>", or "A bouquet for you" with no
  sender name (the reveal card's `cardTitle`). A long name shrinks the
  title's font until it fits the width with the side margins.
- **Footer:** "pyrrose", small and faint.
- **The bouquet** is seen from the angle the recipient page opens at (yaw
  0.6, pitch 0.42), whole and still, with no highlight, labels or reveal.
- **Framing:** the bouquet fills the band between the title and the footer
  as in the approved sample: its drawn outline about 90% of the band's
  height, with no part touching the band's edges, whatever its shape (a
  small posy and a long cascade come out the same size).
- **Centring:**
  - Horizontally, by the middle of the drawn characters (their ink), not
    the outline. A thin sprig sticking out on one side must not pull the
    flowers off-centre; on the sample, centring by outline left the ink
    14 px left of the middle and it looked off.
  - Vertically, by the outline, so the gaps above and below are even.
  - The title and footer are centred on the picture.
- **Detail:** dense enough to read as the page does up close (the sample
  used 11 px characters, about 120 columns, at detail 2).
- **Never in the picture:** the note, the song, the recipient's name.

## The send step

The picture is made when the send step opens, alongside the link, so it is
ready before any button is pressed. (Phones only open the share sheet
during the tap itself; making the picture then would be too late.) A small
copy of it shows in the step so the sender sees what goes out.

Buttons, by what the device can do:

| Device | Buttons |
| :- | :- |
| Can share files (most phones) | **share** (primary), copy link, email it, open it |
| Can't share files (computers, older phones) | **copy link** (primary), save picture, email it, open it |

- **share:** opens the share sheet with the PNG and, as text, the title
  and the link ("A bouquet from Sam: https://…"). It also copies the link
  and then says: "The link is copied too. If it didn't come through, paste
  it under the picture." Cancelling the sheet says nothing.
  - Never more than one share sheet per tap (phones refuse a second). If an
    app refuses the picture, the page says "That app didn't take the
    picture. Tap share again to send just the link.", and the next tap
    sends the link alone. If the picture couldn't be made at all, "share"
    sends the link alone. (Changed 2026-12-05, see
    [small-known-issues.md](small-known-issues.md).)
  - The picture is drawn in a background worker where the browser allows
    it (`share/makePicture.js`, `share/pictureWorker.js`), so the step
    doesn't freeze; elsewhere on the page as before.
- **save picture:** downloads the PNG, named from the title
  (`bouquet-from-sam.png`, or `bouquet.png`).
- **email it:** a `mailto:` link with no address (they choose it in their
  mail app). Subject: the title. Body: the title, a blank line, the link,
  then "Open it to see the bouquet turn and read what each flower means."
  Next to it, faint: "Attach the saved picture if you'd like it in the
  email too." On phones that can share files, "share" with the mail app is
  the way to send the picture by email.
- **copy link** and **open it** stay as they are, as does the warning that
  anyone with the link can read the note.
- The step's stale comment ("Email comes with the backend") goes.

## The fixed preview card

A safety net for a bare pasted link: one picture and title for every link.

- `og:` and `twitter:` tags in the recipient page, the creator and the
  landing page: title "A bouquet for you" (landing and creator: "Pyrrose:
  make a bouquet"), a one-line description, and the card image.
- **The image:** 1200 × 630, a fixed sample bouquet drawn by the same
  picture code in a landscape layout, committed as a PNG in `web/public/`.
- Cards need the image's full address. The site's address arrives with
  hosting in Phase G, so the tags take it from a build setting, and a
  build without it leaves the image tag out rather than writing a wrong
  address.

## Constraints

- The engine stays DOM-free. Whatever decides the picture's layout
  (framing, ink centring, title fitting, file name, email text) is plain
  functions, tested in Node; only the drawing touches a canvas.
- No new runtime dependencies.
- The picture is made in the sender's browser; nothing is uploaded.

## Left to the builder

- Module names and where the drawing lives (`share/` next to `link.js` is
  the natural home).
- How framing reaches the target size (for example render once, measure
  the outline, adjust the distance and render again).
- Making the 1200 × 630 card image (a lab button or a one-off browser
  script), as long as the committed PNG comes from the picture code.
- The exact build setting name for the site address.

## Risks to check on a real phone

- Whether copying the link after the share sheet closes works on iOS
  Safari, which may refuse clipboard writes outside a tap. If it fails,
  the copy happens before the sheet opens instead.
- Which apps keep the text when a picture is shared (iMessage, WhatsApp,
  Instagram, Messenger).

## As shipped

Built on `feat/share-picture-and-email` (2026-12-05).

| Piece | Where |
| :- | :- |
| Layout, framing, centring, title size, file name (DOM-free) | `web/src/share/picture.js` |
| Drawing the PNG | `web/src/share/drawPicture.js` |
| Share text, email link, copy (DOM-free) | `web/src/share/message.js` |
| The send step | `web/src/creator/steps/send.js` |
| Card tags | `web/scripts/previewTags.js`, written by a plugin in `web/vite.config.js` |
| Card picture | `web/public/card.png`, from the lab's "save card image" ("Classic red", 1200 × 630) |

The build setting for the site's address is `SITE_URL`
(for example `SITE_URL=https://example.org/pyrrose/ npm run build`).

### Changes made while building, and why

- **Framing repeats until the size is right** (up to 4 re-renders, stopping
  within 2%). One measure-and-zoom step left a single rose at 79% of the
  band: perspective makes the first estimate fall short up close.
- **Centring uses the drawn pixels.** After drawing, the bouquet moves so
  its pixel ink sits on the middle, still kept inside the band. Counting
  cells left a single rose 25 px right by eye, because thin and dim
  characters carry less ink.
- **Detail drops for big bouquets.** Detail 2 unless the points would pass
  the budget; the 30-stem preset draws at detail 1 (430k points) in about
  0.4 s.
- **`cardTitle` moved to `bouquet/words.js`**, since `viewer/reveal.js`
  reads `window` when it loads.
- **Every failure says what to do:** "Sharing didn't work. Use copy link
  instead." (both shares refused), "If the link didn't come through, use
  copy link and paste it under the picture." (shared, but the clipboard
  refused), "The picture couldn't be made. The link still works."
- **The shared text no longer starts with "For Alex."**: the recipient's
  name stays out of everything that leaves the app.
- **The card picture is precached** by the service worker with the other
  images.

### Verified

- Browser, 1080 × 1080 pictures measured by their pixels: the sample, a
  single bare rose, the bridal cascade and a 40-character name with an
  emoji all have their ink within 1 px of the middle and stay inside the
  band; title and footer within 2 px.
- The send step at 390 × 844 and 1400 × 900: buttons by device, share
  (stubbed) with the PNG and text, cancel, refusal fallback, save picture
  (`bouquet-from-sam.png`), the email link, leaving mid-picture, a
  shuffled bouquet's new picture.
- Builds with and without `SITE_URL`; a bouquet made on the built creator
  opens on the built recipient page.

### Still to check on a real phone

- The share sheet with iMessage and WhatsApp (does the text survive with
  the picture?).
- Copying the link after the sheet closes on iOS Safari.
- "Email it" in the phone's mail app.

### Note for deploys

The service worker keeps serving the previous build until it updates in
the background, so the first visit after a deploy can show the old send
step; the next load shows the new one.

