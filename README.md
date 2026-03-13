# Identity Verification Assistant

This repository contains a Manifest V3 browser extension that detects identity-check popups and clicks the **Verify** action automatically.

## Files

- `manifest.json` - extension config
- `content.js` - identity-check detection + verify-action helper

## Install (Chrome / Edge)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this repository folder.
5. Refresh the target website page.

## What it does

- Runs on all websites.
- Detects identity-check popup text such as:
  - `Complete a quick identity check`
  - `Phone verification`
  - `Verify with SMS`
  - `Confirm your identity in two steps using your government-issued ID`
- Finds a visible verification control (`Verify`, `Verify with SMS`, `Start verification`, `Continue`).
- Clicks the verification control automatically once detected.
- Re-checks repeatedly if the popup is injected again.
- Logs a console message (`[Verification Assistant] ...`) so you can confirm it ran.

## Notes

- This extension does not bypass identity checks. It only helps trigger the verify flow; you still complete the official verification process yourself.
