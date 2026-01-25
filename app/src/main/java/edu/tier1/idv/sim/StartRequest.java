package edu.tier1.idv.sim;

public final class StartRequest {
    private final String sessionId;
    private final String nonce;
    private final long timestampMs;

    public StartRequest(String sessionId, String nonce, long timestampMs) {
        this.sessionId = sessionId;
        this.nonce = nonce;
        this.timestampMs = timestampMs;
    }

    public String getSessionId() {
        return sessionId;
    }

    public String getNonce() {
        return nonce;
    }

    public long getTimestampMs() {
        return timestampMs;
    }

    public String toBodyString() {
        return "sessionId=" + sessionId
                + ";nonce=" + nonce
                + ";timestampMs=" + timestampMs;
    }
}
