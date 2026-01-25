 # IDV Resilience Simulation - Architectural Blueprint
 
 ## Purpose
 This project provides an academic, browser-style IDV resilience simulation that
 models the handshake between a Platform and a Verification Service. It focuses
 on integrity controls (signed payloads, nonces, timestamp checks) and shows how
 a client-side "forced success" signal should be rejected without server-side
 validation or a trusted signature.
 
Implementation: The primary deliverable is a browser extension (Manifest V3)
that uses Web Crypto to sign and verify payloads, simulate nonces, and emit a
verification success token upon valid results. An optional Android Java POC is
also included to mirror the same UX flow for mobile-style demonstrations.

The extension also includes a **local-only content script** (localhost /
127.0.0.1) and injector to let researchers send test verification results from
their own lab pages. Results are rejected unless they satisfy signature, nonce,
timestamp, and session validation.
 
 ## System Diagram (Conceptual)
 
 +---------------------+                     +---------------------------+
 |     Platform Node   |                     |  Verification Service     |
 |  (Outlier-like)     |                     |    (Persona-like)         |
 +----------+----------+                     +-------------+-------------+
            |  /start (nonce, sessionId)                   |
            +--------------------------------------------->|
            |                                              |
            |   ID Upload / Biometric Events               |
            |<---------------------------------------------+
            |                                              |
            |  /result (signed payload + nonce + ts)       |
            |<---------------------------------------------+
            |                                              |
            |  Verify signature + nonce + timestamp        |
            |  Issue "Verification Success" token          |
            +----------------------------------------------+
 
 ## Primary Components
 - PlatformService: initiates sessions, validates signed results, and issues a
   success token only when integrity checks pass.
 - VerificationService: simulates ID upload and biometric scan events, then
   returns a signed verification payload.
 - ProtocolInspector: captures a trace of API-like events and their security
   headers for teaching and auditing.
 - OutlierAi: a lightweight risk signal generator to demonstrate "outlier" paths.
 
 ## Handshake Sequence
 1. PlatformService generates a sessionId and nonce.
 2. VerificationService simulates ID upload and biometric scan.
 3. VerificationService builds a canonical payload, signs it with HMAC-SHA256,
    and includes nonce + timestamp.
 4. PlatformService verifies signature and nonce freshness.
 5. PlatformService issues a "Verification Success" token if valid.
 
 ## "Forced Success" Interception Scenario
 - An attacker attempts to inject a forged "Verification Complete" payload.
 - PlatformService rejects the attempt if:
   - Signature is invalid, or
   - Nonce is missing or reused, or
   - Timestamp falls outside the acceptance window.
 
 ## Protocol Inspector
 The Protocol Inspector records:
 - Endpoint name and direction (Platform -> Verification or reverse)
 - Headers (X-Nonce, X-Timestamp, X-Signature, X-Session)
 - Payload (canonical key-value string for reproducibility)
 - Outcome (accepted, rejected)

## Extension Components
- **background.js / background.ts**: Service worker managing handshake logic,
  signature validation, nonce tracking, and token issuance.
- **popup.html / popup.js / popup.tsx**: UI for running the simulation and
  viewing the Protocol Inspector log.
- **content.js / content.ts**: Local-only content script (localhost) that
  forwards lab-page messages to the service worker.
- **injector.js / injector.ts**: Injected helper to emit lab events from a page.
- **mock_payloads.json**: Template payloads for research scenarios.
 
 ## Suggested Research Experiments
 - Compare acceptance vs. rejection for:
   - Valid signatures vs. forged signatures
   - Fresh nonces vs. replayed nonces
   - Valid timestamps vs. stale timestamps
 - Toggle "forced success" to observe UI resilience and alert paths
 
