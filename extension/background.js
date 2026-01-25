const SHARED_SECRET = "idv-shared-secret";
const PLATFORM_TOKEN_SECRET = "platform-token-secret";
const ATTACKER_SECRET = "attacker-secret";

const NONCE_TTL_MS = 120000;
const MAX_CLOCK_SKEW_MS = 120000;
const STEP_DELAY_MS = 200;

const ports = new Set();
let runInProgress = false;

const state = {
  events: [],
  platformStatus: "Idle",
  platformToken: "none",
  platformForcedStatus: "Forced attempt not simulated",
  verificationStatus: "Idle",
  verificationRisk: "unknown",
  sessionId: null,
  expectedNonce: null,
  usedNonces: new Map(),
  subjectCounter: 0
};

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "popup") {
    return;
  }
  ports.add(port);
  port.onDisconnect.addListener(() => ports.delete(port));
  port.onMessage.addListener((message) => handleMessage(message));
  port.postMessage({
    type: "INIT",
    state: snapshotState(),
    events: [...state.events]
  });
});

function handleMessage(message) {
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

function broadcast(message) {
  ports.forEach((port) => {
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

function recordEvent(event) {
  state.events.push(event);
  broadcast({ type: "EVENT", event });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function hashString(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function assessRisk(sessionId, subjectId) {
  const bucket = hashString(sessionId + ":" + subjectId) % 3;
  if (bucket === 0) {
    return { level: "low", reason: "baseline match to expected profile" };
  }
  if (bucket === 1) {
    return { level: "elevated", reason: "device telemetry outlier detected" };
  }
  return { level: "high", reason: "biometric variance above threshold" };
}

function pruneNonces(nowMs) {
  for (const [nonce, timestamp] of state.usedNonces.entries()) {
    if (nowMs - timestamp > NONCE_TTL_MS) {
      state.usedNonces.delete(nonce);
    }
  }
}

function isFreshNonce(nonce, nowMs) {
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

function canonicalPayload(payload) {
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

async function hmacSign(data, secret) {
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

async function hmacVerify(data, secret, signature) {
  if (!signature) {
    return false;
  }
  const expected = await hmacSign(data, secret);
  return timingSafeEquals(expected, signature);
}

function timingSafeEquals(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function validatePayload(payload) {
  const nowMs = Date.now();
  if (!payload) {
    return { accepted: false, reason: "missing payload" };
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

async function issueToken(payload) {
  const tokenBody = [
    `sessionId=${payload.sessionId}`,
    `subjectId=${payload.subjectId}`,
    `issuedAtMs=${Date.now()}`,
    `status=${payload.status}`
  ].join(";");
  const signature = await hmacSign(tokenBody, PLATFORM_TOKEN_SECRET);
  return `${tokenBody};sig=${signature}`;
}

async function runSimulation(simulateForced) {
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
