# Popup Blocker Extension (V2)

This repository contains a Manifest V3 browser extension that force-hides intrusive identity-check popups and their blocking overlays.

## Files

- `manifest.json` - extension config
- `content.js` - popup detection + blocking logic

## Install (Chrome / Edge)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this repository folder.
5. Refresh the target website page.

## What it does (V2)

- Runs on all websites.
- Targets identity-check popup phrases directly (including:
  - `Complete a quick identity check`
  - `Phone verification`
  - `Verify with SMS`
  - `Confirm your identity in two steps using your government-issued ID`)
- Finds the popup container from matched text and force-hides it.
- Removes associated overlays/backdrops.
- Re-applies blocking repeatedly if the site re-injects the popup.
- Restores page scrolling when the site locks body/html scrolling.
- Logs a console message when a popup layer is removed (`[Popup Blocker] ...`) so you can verify it is active.

## Notes

- Some sites enforce verification server-side; this extension removes visual blockers only.
