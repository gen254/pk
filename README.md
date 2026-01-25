# IDV Resilience Simulation (Browser Extension)

This repository contains a proof-of-concept simulation of a high-fidelity
identity verification (IDV) handshake between a Platform (Outlier-like) and a
Verification Service (Persona-like). The project is designed for educational
analysis of UX flow, protocol integrity, and resilience against client-side
"forced success" signals.

The **browser extension** uses Web Crypto to produce and verify signed payloads,
nonces, and timestamp checks, then issues a "Verification Success" token when
validation passes. It also includes a forced-success interception scenario to
demonstrate rejection of forged signals.

## Features
- Dual-node simulation: Platform and Verification Service in one app
- Handshake sequence: ID upload, biometric scan, reciprocal confirmation
- Protocol Inspector: real-time log of API-like calls and security headers
- "Forced Success" interception test to demonstrate integrity protections

## Project Structure
```
extension/manifest.json
extension/background.js
extension/background.ts
extension/content.js
extension/content.ts
extension/injector.js
extension/injector.ts
extension/mock_payloads.json
extension/styles.css
extension/popup/popup.html
extension/popup/popup.js
extension/popup/popup.tsx
app/src/main/java/edu/tier1/idv/...
app/src/main/res/layout/activity_main.xml
docs/ARCHITECTURE.md
```

## How It Works (High Level)
1. Platform starts a session with a nonce.
2. Verification Service simulates ID upload + biometric scan.
3. Verification Service returns a signed payload (HMAC-SHA256).
4. Platform validates signature, nonce freshness, and timestamp.
5. Platform issues a "Verification Success" token on valid results.

See `docs/ARCHITECTURE.md` for a full blueprint and threat scenarios.

## Usage (Browser Extension)
1. Open Chrome and visit `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder.
4. Open the extension popup.
5. Use **Run Handshake** to simulate success.
6. Use **Simulate Forced Success** to test interception rejection.

### Local Lab Page Integration (Optional)
The extension includes a content script that only runs on `localhost`/`127.0.0.1`
to demonstrate how untrusted page signals are rejected without valid signatures.
From a local test page, you can emit messages with:

```
window.idvLab.sendVerificationResult({
  sessionId: "...",
  subjectId: "...",
  status: "success",
  riskLevel: "low",
  issuedAtMs: Date.now(),
  nonce: "...",
  forced: false,
  signature: "..."
});
```

The Platform will **reject** payloads unless the signature, nonce, timestamp,
and session match the active handshake. This intentionally avoids live third-party
IDV integrations for safety and ethics.

## Android POC (Optional)
The Android Java POC remains in `app/` for environments where a mobile-style
simulation is useful. The UI mirrors the extension behavior.

