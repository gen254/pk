/* Source reference for popup.html/popup.js. Build step not included. */
import React, { useEffect, useMemo, useState } from "react";

declare const chrome: any;

type PopupState = {
  platformStatus: string;
  platformToken: string;
  platformForcedStatus: string;
  verificationStatus: string;
  verificationRisk: string;
  sessionId: string | null;
};

type ProtocolEvent = {
  timestamp: number;
  source: string;
  destination: string;
  method: string;
  endpoint: string;
  headers: Record<string, string>;
  body: string;
  outcome: string;
};

const initialState: PopupState = {
  platformStatus: "Idle",
  platformToken: "none",
  platformForcedStatus: "Not simulated",
  verificationStatus: "Idle",
  verificationRisk: "unknown",
  sessionId: null
};

export function Popup() {
  const [state, setState] = useState<PopupState>(initialState);
  const [events, setEvents] = useState<ProtocolEvent[]>([]);

  useEffect(() => {
    const port = chrome.runtime.connect({ name: "popup" });
    port.onMessage.addListener((message: any) => {
      if (!message) {
        return;
      }
      if (message.type === "INIT") {
        setState(message.state || initialState);
        setEvents(Array.isArray(message.events) ? message.events : []);
      } else if (message.type === "EVENT") {
        setEvents((prev) => [...prev, message.event]);
      } else if (message.type === "CLEAR") {
        setEvents([]);
      } else if (message.type === "STATE") {
        setState(message.state || initialState);
      }
    });

    return () => port.disconnect();
  }, []);

  const logText = useMemo(
    () => events.map(formatEvent).join("\n"),
    [events]
  );

  return (
    <div className="popup-root">
      <header>
        <h1>IDV Resilience Simulation</h1>
        <p className="subtitle">Academic extension for handshake integrity testing</p>
      </header>

      <section className="grid">
        <div className="card">
          <h2>Platform Node</h2>
          <div className="metric">
            <span className="label">Session</span>
            <span className="value">{state.sessionId || "none"}</span>
          </div>
          <div className="metric">
            <span className="label">Status</span>
            <span className="value">{state.platformStatus}</span>
          </div>
          <div className="metric">
            <span className="label">Token</span>
            <span className="value">{state.platformToken}</span>
          </div>
          <div className="metric">
            <span className="label">Forced Attempt</span>
            <span className="value">{state.platformForcedStatus}</span>
          </div>
        </div>

        <div className="card">
          <h2>Verification Service</h2>
          <div className="metric">
            <span className="label">Status</span>
            <span className="value">{state.verificationStatus}</span>
          </div>
          <div className="metric">
            <span className="label">Risk Signal</span>
            <span className="value">{state.verificationRisk}</span>
          </div>
        </div>
      </section>

      <section className="actions">
        <button onClick={() => chrome.runtime.sendMessage({ type: "RUN_HANDSHAKE" })}>
          Run Handshake
        </button>
        <button
          onClick={() =>
            chrome.runtime.sendMessage({ type: "RUN_HANDSHAKE", simulateForced: true })
          }
        >
          Simulate Forced Success
        </button>
        <button
          className="secondary"
          onClick={() => chrome.runtime.sendMessage({ type: "CLEAR_LOG" })}
        >
          Clear Log
        </button>
      </section>

      <section className="inspector">
        <div className="inspector-header">
          <h2>Protocol Inspector</h2>
          <span className="note">Mocked API traffic with signed payloads & nonces</span>
        </div>
        <pre>{logText}</pre>
      </section>

      <footer>
        <p>Educational simulation only. Live third-party IDV integrations are not included.</p>
      </footer>
    </div>
  );
}

function formatEvent(event: ProtocolEvent) {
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
