/* Source reference for background.js (runtime). */
declare const chrome: any;

const SHARED_SECRET = "idv-shared-secret";
const PLATFORM_TOKEN_SECRET = "platform-token-secret";
const ATTACKER_SECRET = "attacker-secret";

const NONCE_TTL_MS = 120000;
const MAX_CLOCK_SKEW_MS = 120000;
const STEP_DELAY_MS = 200;
const MOCK_PAYLOADS_URL = "mock_payloads.json";

const ports = new Set<any>();
let runInProgress = false;
let mockPayloads: any = null;

const state = {
  events: [] as any[],
  platformStatus: "Idle",
  platformToken: "none",
  platformForcedStatus: "Forced attempt not simulated",
  verificationStatus: "Idle",
  verificationRisk: "unknown",
  sessionId: null as string | null,
  expectedNonce: null as string | null,
  usedNonces: new Map<string, number>(),
  subjectCounter: 0
};

chrome.runtime.onConnect.addListener((port: any) => {
  if (port.name !== "popup") {
    return;
  }
  ports.add(port);
  port.onDisconnect.addListener(() => ports.delete(port));
  port.onMessage.addListener((message: any) => handleMessage(message));
  port.postMessage({
    type: "INIT",
    state: snapshotState(),
    events: [...state.events]
  });
});

chrome.runtime.onMessage.addListener((message: any, sender: any, sendResponse: any) => {
  if (!message || !message.type) {
    return false;
  }
  if (message.type === "LAB_EVENT") {
    handleLabEvent(message.payload, sender)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (message.type === "RUN_HANDSHAKE") {
    runSimulation(Boolean(message.simulateForced))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (message.type === "CLEAR_LOG") {
    clearLog();
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

loadMockPayloads().catch(() => {
  mockPayloads = null;
});

function handleMessage(message: any) {
  if (!message || !message.type) {
    return;
  }
  if (message.type === "RUN_HANDSHAKE") {
    runSimulation(Boolean(message.simulateForced)).catch(() => {
      runInProgress = false;
    });
  } else if (message.type === "CLEAR_LOG") {
    clearLog();
  }
}

function snapshotState() {
  return {
    platformStatus: state.platformStatus,
    platformToken: state.platformToken,
    platformForcedStatus: state.platformForcedStatus,
    verificationStatus: state.verificationStatus,
    verificationRisk: state.verificationRisk,
    sessionId: state.sessionId
  };
}

function broadcast(message: any) {
  ports.forEach((port: any) => {
    try {
      port.postMessage(message);
    } catch (error) {
      // Ignore stale ports.
    }
  });
}

function clearLog() {
  state.events = [];
  broadcast({ type: "CLEAR" });
}

function resetState() {
  state.events = [];
  state.platformStatus = "Idle";
  state.platformToken = "none";
  state.platformForcedStatus = "Forced attempt not simulated";
  state.verificationStatus = "Idle";
  state.verificationRisk = "unknown";
  state.sessionId = null;
  state.expectedNonce = null;
  state.usedNonces.clear();
  broadcast({ type: "STATE", state: snapshotState() });
  broadcast({ type: "CLEAR" });
}

function recordEvent(event: any) {
  state.events.push(event);
  broadcast({ type: "EVENT", event });
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function hashString(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function assessRisk(sessionId: string, subjectId: string) {
  const bucket = hashString(sessionId + ":" + subjectId) % 3;
  if (bucket === 0) {
    return { level: "low", reason: "baseline match to expected profile" };
  }
  if (bucket === 1) {
    return { level: "elevated", reason: "device telemetry outlier detected" };
  }
  return { level: "high", reason: "biometric variance above threshold" };
}

function pruneNonces(nowMs: number) {
  for (const [nonce, timestamp] of state.usedNonces.entries()) {
    if (nowMs - timestamp > NONCE_TTL_MS) {
      state.usedNonces.delete(nonce);
    }
  }
}

function isFreshNonce(nonce: string, nowMs: number) {
  if (!nonce) {
    return false;
  }
  pruneNonces(nowMs);
  if (state.usedNonces.has(nonce)) {
    return false;
  }
  state.usedNonces.set(nonce, nowMs);
  return true;
}

function canonicalPayload(payload: any) {
  return [
    `sessionId=${payload.sessionId}`,
    `subjectId=${payload.subjectId}`,
    `status=${payload.status}`,
    `riskLevel=${payload.riskLevel}`,
    `issuedAtMs=${payload.issuedAtMs}`,
    `nonce=${payload.nonce}`,
    `forced=${payload.forced}`
  ].join(";");
}

async function hmacSign(data: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return arrayBufferToBase64(signature);
}

async function hmacVerify(data: string, secret: string, signature: string) {
  if (!signature) {
    return false;
  }
  const expected = await hmacSign(data, secret);
  return timingSafeEquals(expected, signature);
}

function timingSafeEquals(a: string, b: string) {
  if (a.length !== b.length) {
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function validatePayload(payload: any) {
  const nowMs = Date.now();
  if (!payload) {
    return { accepted: false, reason: "missing payload" };
  }
  if (!payload.sessionId || payload.sessionId !== state.sessionId) {
    return { accepted: false, reason: "session mismatch" };
  }
  if (!payload.subjectId || !payload.status) {
    return { accepted: false, reason: "missing fields" };
  }
  if (!payload.nonce || typeof payload.issuedAtMs !== "number") {
    return { accepted: false, reason: "missing nonce or timestamp" };
  }
  if (!payload.signature) {
    return { accepted: false, reason: "missing signature" };
  }
  if (!state.expectedNonce || payload.nonce !== state.expectedNonce) {
    return { accepted: false, reason: "nonce mismatch" };
  }
  if (Math.abs(nowMs - payload.issuedAtMs) > MAX_CLOCK_SKEW_MS) {
    return { accepted: false, reason: "stale timestamp" };
  }
  const canonical = canonicalPayload(payload);
  const signatureValid = await hmacVerify(canonical, SHARED_SECRET, payload.signature);
  if (!signatureValid) {
    return { accepted: false, reason: "invalid signature" };
  }
  if (!isFreshNonce(payload.nonce, nowMs)) {
    return { accepted: false, reason: "nonce replayed" };
  }
  return { accepted: true, reason: "ok" };
}

async function issueToken(payload: any) {
  const tokenBody = [
    `sessionId=${payload.sessionId}`,
    `subjectId=${payload.subjectId}`,
    `issuedAtMs=${Date.now()}`,
    `status=${payload.status}`
  ].join(";");
  const signature = await hmacSign(tokenBody, PLATFORM_TOKEN_SECRET);
  return `${tokenBody};sig=${signature}`;
}

async function loadMockPayloads() {
  try {
    const response = await fetch(chrome.runtime.getURL(MOCK_PAYLOADS_URL));
    if (!response.ok) {
      throw new Error("Failed to load mock payloads");
    }
    mockPayloads = await response.json();
  } catch (error) {
    mockPayloads = null;
  }
}

function formatPayloadBody(payload: any) {
  if (!payload) {
    return "null";
  }
  if (payload.sessionId && payload.subjectId) {
    return `${canonicalPayload(payload)};signature=${payload.signature || "none"}`;
  }
  return JSON.stringify(payload);
}

function buildHeadersFromPayload(payload: any) {
  if (!payload) {
    return {};
  }
  return {
    "X-Session": payload.sessionId || "unknown",
    "X-Nonce": payload.nonce || "unknown",
    "X-Timestamp": String(payload.issuedAtMs || Date.now()),
    "X-Signature": payload.signature || "none"
  };
}

async function runSimulation(simulateForced: boolean) {
  if (runInProgress) {
    return;
  }
  runInProgress = true;
  resetState();

  const sessionId = `session-${crypto.randomUUID()}`;
  const nonce = generateNonce();
  state.sessionId = sessionId;
  state.expectedNonce = nonce;
  broadcast({ type: "STATE", state: snapshotState() });

  const startRequest = {
    sessionId,
    nonce,
    timestampMs: Date.now()
  };

  recordEvent({
    timestamp: Date.now(),
    source: "Platform",
    destination: "VerificationService",
    method: "POST",
    endpoint: "/start",
    headers: {
      "X-Session": sessionId,
      "X-Nonce": nonce,
      "X-Timestamp": String(startRequest.timestampMs)
    },
    body: `sessionId=${sessionId};nonce=${nonce};timestampMs=${startRequest.timestampMs}`,
    outcome: "sent"
  });
  state.platformStatus = "Session started";
  broadcast({ type: "STATE", state: snapshotState() });
  await delay(STEP_DELAY_MS);

  recordEvent({
    timestamp: Date.now(),
    source: "Platform",
    destination: "VerificationService",
    method: "POST",
    endpoint: "/id-upload",
    headers: {
      "X-Session": sessionId,
      "X-Nonce": nonce
    },
    body: "document=passport;quality=high",
    outcome: "received"
  });
  await delay(STEP_DELAY_MS);

  recordEvent({
    timestamp: Date.now(),
    source: "Platform",
    destination: "VerificationService",
    method: "POST",
    endpoint: "/biometric-scan",
    headers: {
      "X-Session": sessionId,
      "X-Nonce": nonce
    },
    body: "liveness=pass;match=0.97",
    outcome: "received"
  });
  await delay(STEP_DELAY_MS);

  const subjectId = `subject-${++state.subjectCounter}`;
  const risk = assessRisk(sessionId, subjectId);
  state.verificationStatus = "Verification complete (status=success)";
  state.verificationRisk = `${risk.level} (${risk.reason})`;
  broadcast({ type: "STATE", state: snapshotState() });

  const payload = {
    sessionId,
    subjectId,
    status: "success",
    riskLevel: risk.level,
    issuedAtMs: Date.now(),
    nonce,
    forced: false
  };
  payload.signature = await hmacSign(canonicalPayload(payload), SHARED_SECRET);

  recordEvent({
    timestamp: Date.now(),
    source: "VerificationService",
    destination: "Platform",
    method: "POST",
    endpoint: "/result",
    headers: {
      "X-Session": sessionId,
      "X-Nonce": nonce,
      "X-Timestamp": String(payload.issuedAtMs),
      "X-Signature": payload.signature
    },
    body: `${canonicalPayload(payload)};signature=${payload.signature}`,
    outcome: "signed"
  });
  await delay(STEP_DELAY_MS);

  if (simulateForced) {
    const forged = {
      sessionId,
      subjectId,
      status: "success",
      riskLevel: "unknown",
      issuedAtMs: Date.now(),
      nonce,
      forced: true
    };
    forged.signature = await hmacSign(canonicalPayload(forged), ATTACKER_SECRET);
    const forcedResult = await validatePayload(forged);
    state.platformForcedStatus = forcedResult.accepted
      ? "Forced attempt accepted (unexpected)"
      : "Forced attempt rejected";
    broadcast({ type: "STATE", state: snapshotState() });
    recordEvent({
      timestamp: Date.now(),
      source: "Interceptor",
      destination: "Platform",
      method: "POST",
      endpoint: "/result",
      headers: {
        "X-Session": sessionId,
        "X-Nonce": nonce,
        "X-Timestamp": String(forged.issuedAtMs),
        "X-Signature": forged.signature
      },
      body: `${canonicalPayload(forged)};signature=${forged.signature}`,
      outcome: forcedResult.accepted ? "accepted" : `rejected: ${forcedResult.reason}`
    });
    await delay(STEP_DELAY_MS);
  } else {
    state.platformForcedStatus = "Forced attempt not simulated";
    broadcast({ type: "STATE", state: snapshotState() });
  }

  const result = await validatePayload(payload);
  if (result.accepted) {
    state.platformStatus = `Verification Success (risk=${payload.riskLevel})`;
    state.platformToken = await issueToken(payload);
  } else {
    state.platformStatus = `Rejected: ${result.reason}`;
    state.platformToken = "none";
  }
  broadcast({ type: "STATE", state: snapshotState() });

  recordEvent({
    timestamp: Date.now(),
    source: "Platform",
    destination: "VerificationService",
    method: "POST",
    endpoint: "/confirmation",
    headers: {
      "X-Session": sessionId,
      "X-Verification-Token": state.platformToken
    },
    body: state.platformToken,
    outcome: result.accepted ? "token issued" : "token withheld"
  });

  runInProgress = false;
}

async function handleLabEvent(eventPayload: any, sender: any) {
  if (!eventPayload || !eventPayload.type) {
    return;
  }
  const source = "LabPage";
  const destination = "Platform";
  const senderUrl = sender && sender.tab && sender.tab.url ? sender.tab.url : "unknown";

  if (eventPayload.type === "injector-ready") {
    recordEvent({
      timestamp: Date.now(),
      source,
      destination,
      method: "POST",
      endpoint: "/lab-ready",
      headers: { "X-Origin": senderUrl },
      body: JSON.stringify(eventPayload.payload || {}),
      outcome: "ready"
    });
    return;
  }

  if (eventPayload.type !== "verification-result") {
    recordEvent({
      timestamp: Date.now(),
      source,
      destination,
      method: "POST",
      endpoint: "/lab-event",
      headers: { "X-Origin": senderUrl },
      body: JSON.stringify(eventPayload),
      outcome: "ignored"
    });
    return;
  }

  const payload = eventPayload.payload;
  let validation = { accepted: false, reason: "no active session" };
  if (state.sessionId) {
    validation = await validatePayload(payload);
  }

  if (validation.accepted) {
    state.platformStatus = `Verification Success (risk=${payload.riskLevel})`;
    state.platformToken = await issueToken(payload);
  } else {
    state.platformStatus = `Rejected: ${validation.reason}`;
    state.platformToken = "none";
  }
  broadcast({ type: "STATE", state: snapshotState() });

  recordEvent({
    timestamp: Date.now(),
    source,
    destination,
    method: "POST",
    endpoint: "/lab-result",
    headers: buildHeadersFromPayload(payload),
    body: formatPayloadBody(payload),
    outcome: validation.accepted ? "accepted" : `rejected: ${validation.reason}`
  });
}
