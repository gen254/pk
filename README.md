# Popup Blocker Extension

This repository contains a Manifest V3 browser extension that force-hides intrusive modal popups and their dark background overlays (including identity-check style blocks like the one in your screenshot).

## Files

- `manifest.json` - extension config
- `content.js` - popup detection + blocking logic

## Install (Chrome / Edge)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this repository folder.
5. Refresh the target website page.

## What it does

- Runs on all websites.
- Detects common modal/backdrop patterns (`dialog`, `role="dialog"`, `aria-modal`, modal classes, etc.).
- Blocks large fixed overlays and centered high z-index popup containers.
- Re-applies blocking if the site tries to inject the popup again.
- Restores page scrolling when sites lock the page during popup display.

## Notes

- Some sites enforce verification server-side; this extension only removes the visual blocking layers in the browser.
