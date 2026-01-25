# IDV Resilience Simulation (Android Java POC)

This repository contains a proof-of-concept simulation of a high-fidelity
identity verification (IDV) handshake between a Platform (Outlier-like) and a
Verification Service (Persona-like). The project is designed for educational
analysis of UX flow, protocol integrity, and resilience against client-side
"forced success" signals.

**Note:** The implementation is delivered in **Java for Android** to align with
the project constraint on language. The UI and flow emulate the requested
browser-based extension behavior.

## Features
- Dual-node simulation: Platform and Verification Service in one app
- Handshake sequence: ID upload, biometric scan, reciprocal confirmation
- Protocol Inspector: real-time log of API-like calls and security headers
- "Forced Success" interception test to demonstrate integrity protections

## Project Structure
```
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

## Usage (Android Studio)
1. Open the repository in Android Studio.
2. Ensure the app module points to `app/src/main`.
3. Run on an emulator or device.
4. Use "Run Handshake" to simulate success.
5. Use "Simulate Forced Success" to test interception rejection.

