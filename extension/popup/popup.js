const platformSession = document.getElementById("platformSession");
const platformStatus = document.getElementById("platformStatus");
const platformToken = document.getElementById("platformToken");
const platformForced = document.getElementById("platformForced");
const verificationStatus = document.getElementById("verificationStatus");
const verificationRisk = document.getElementById("verificationRisk");
const inspectorLog = document.getElementById("inspectorLog");

const runHandshakeButton = document.getElementById("runHandshake");
const runForcedButton = document.getElementById("runForced");
const clearLogButton = document.getElementById("clearLog");

const port = chrome.runtime.connect({ name: "popup" });

port.onMessage.addListener((message) => {
  if (!message) {
    return;
  }
  if (message.type === "INIT") {
    updateState(message.state);
    clearLog();
    if (Array.isArray(message.events)) {
      message.events.forEach((event) => appendEvent(event));
    }
  } else if (message.type === "EVENT") {
    appendEvent(message.event);
  } else if (message.type === "CLEAR") {
    clearLog();
  } else if (message.type === "STATE") {
    updateState(message.state);
  }
});

runHandshakeButton.addEventListener("click", () => {
  port.postMessage({ type: "RUN_HANDSHAKE", simulateForced: false });
});

runForcedButton.addEventListener("click", () => {
  port.postMessage({ type: "RUN_HANDSHAKE", simulateForced: true });
});

clearLogButton.addEventListener("click", () => {
  port.postMessage({ type: "CLEAR_LOG" });
});

function updateState(state) {
  if (!state) {
    return;
  }
  platformSession.textContent = state.sessionId || "none";
  platformStatus.textContent = state.platformStatus || "Idle";
  platformToken.textContent = state.platformToken || "none";
  platformForced.textContent = state.platformForcedStatus || "Not simulated";
  verificationStatus.textContent = state.verificationStatus || "Idle";
  verificationRisk.textContent = state.verificationRisk || "unknown";
}

function clearLog() {
  inspectorLog.textContent = "";
}

function appendEvent(event) {
  if (!event) {
    return;
  }
  inspectorLog.textContent += formatEvent(event) + "\n";
  inspectorLog.scrollTop = inspectorLog.scrollHeight;
}

function formatEvent(event) {
  const timestamp = new Date(event.timestamp || Date.now());
  const time = timestamp.toLocaleTimeString("en-US", { hour12: false });
  const ms = String(timestamp.getMilliseconds()).padStart(3, "0");
  const headerEntries = event.headers ? Object.entries(event.headers) : [];
  const headerString = headerEntries.length
    ? headerEntries.map(([key, value]) => `${key}=${value}`).join(", ")
    : "none";

  return [
    `[${time}.${ms}] ${event.source} -> ${event.destination} ${event.method} ${event.endpoint}`,
    `  Headers: ${headerString}`,
    `  Body: ${event.body || ""}`,
    `  Outcome: ${event.outcome || ""}`
  ].join("\n");
}
