 # IDV Resilience Simulation - Architectural Blueprint
 
 ## Purpose
 This project provides an academic, browser-style IDV resilience simulation that
 models the handshake between a Platform and a Verification Service. It focuses
 on integrity controls (signed payloads, nonces, timestamp checks) and shows how
 a client-side "forced success" signal should be rejected without server-side
 validation or a trusted signature.
 
 Note: The implementation is delivered as an Android Java proof-of-concept to
 comply with the project constraint that code be Java for Android. The logic and
 UI mirror the requested browser extension behavior for research and UX study.
 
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
 
 ## Suggested Research Experiments
 - Compare acceptance vs. rejection for:
   - Valid signatures vs. forged signatures
   - Fresh nonces vs. replayed nonces
   - Valid timestamps vs. stale timestamps
 - Toggle "forced success" to observe UI resilience and alert paths
 
