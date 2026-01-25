package edu.tier1.idv.sim;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import edu.tier1.idv.crypto.CryptoUtils;
import edu.tier1.idv.protocol.ProtocolEvent;
import edu.tier1.idv.protocol.ProtocolInspector;

public final class PlatformService {
    private static final String PLATFORM_NAME = "Platform";
    private static final long NONCE_TTL_MS = 120_000;
    private static final long MAX_CLOCK_SKEW_MS = 120_000;

    private final ProtocolInspector inspector;
    private final NonceManager nonceManager;
    private final String sharedSecret;
    private final String platformTokenSecret;

    private String expectedNonce;
    private String currentSessionId;
    private String lastStatus = "Idle";
    private String lastToken = "none";

    public PlatformService(ProtocolInspector inspector, String sharedSecret, String platformTokenSecret) {
        this.inspector = inspector;
        this.nonceManager = new NonceManager(NONCE_TTL_MS);
        this.sharedSecret = sharedSecret;
        this.platformTokenSecret = platformTokenSecret;
    }

    public StartRequest startSession() {
        currentSessionId = "session-" + UUID.randomUUID().toString();
        expectedNonce = nonceManager.generateNonce();
        long now = System.currentTimeMillis();

        StartRequest request = new StartRequest(currentSessionId, expectedNonce, now);
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("X-Session", currentSessionId);
        headers.put("X-Nonce", expectedNonce);
        headers.put("X-Timestamp", String.valueOf(now));
        inspector.recordEvent(new ProtocolEvent(
                now,
                PLATFORM_NAME,
                "VerificationService",
                "POST",
                "/start",
                headers,
                request.toBodyString(),
                "sent"
        ));

        lastStatus = "Session started";
        return request;
    }

    public ValidationResult receiveResult(VerificationPayload payload, String source) {
        long now = System.currentTimeMillis();
        ValidationResult result = validatePayload(payload, now);

        Map<String, String> headers = new LinkedHashMap<>();
        if (payload != null) {
            headers.put("X-Session", payload.getSessionId());
            headers.put("X-Nonce", payload.getNonce());
            headers.put("X-Timestamp", String.valueOf(payload.getIssuedAtMs()));
            headers.put("X-Signature", payload.getSignature());
        }

        String body = payload == null ? "null" : payload.toBodyString();
        inspector.recordEvent(new ProtocolEvent(
                now,
                source,
                PLATFORM_NAME,
                "POST",
                "/result",
                headers,
                body,
                result.accepted ? "accepted" : "rejected: " + result.reason
        ));

        if (result.accepted) {
            lastToken = issueToken(payload);
            lastStatus = "Verification Success (risk=" + payload.getRiskLevel() + ")";
        } else {
            lastStatus = "Rejected: " + result.reason;
        }
        return result;
    }

    public String getLastStatus() {
        return lastStatus;
    }

    public String getLastToken() {
        return lastToken;
    }

    public String getCurrentSessionId() {
        return currentSessionId;
    }

    public void reset() {
        lastStatus = "Idle";
        lastToken = "none";
        expectedNonce = null;
        currentSessionId = null;
    }

    private ValidationResult validatePayload(VerificationPayload payload, long nowMs) {
        if (payload == null) {
            return ValidationResult.reject("missing payload");
        }
        if (expectedNonce == null || !expectedNonce.equals(payload.getNonce())) {
            return ValidationResult.reject("nonce mismatch");
        }
        if (Math.abs(nowMs - payload.getIssuedAtMs()) > MAX_CLOCK_SKEW_MS) {
            return ValidationResult.reject("stale timestamp");
        }
        if (!CryptoUtils.verify(payload.canonicalString(), sharedSecret, payload.getSignature())) {
            return ValidationResult.reject("invalid signature");
        }
        if (!nonceManager.isFresh(payload.getNonce(), nowMs)) {
            return ValidationResult.reject("nonce replayed");
        }
        return ValidationResult.accept();
    }

    private String issueToken(VerificationPayload payload) {
        String tokenBody = "sessionId=" + payload.getSessionId()
                + ";subjectId=" + payload.getSubjectId()
                + ";issuedAtMs=" + System.currentTimeMillis()
                + ";status=" + payload.getStatus();
        String signature = CryptoUtils.hmacSha256(tokenBody, platformTokenSecret);
        return tokenBody + ";sig=" + signature;
    }

    public static final class ValidationResult {
        private final boolean accepted;
        private final String reason;

        private ValidationResult(boolean accepted, String reason) {
            this.accepted = accepted;
            this.reason = reason;
        }

        public static ValidationResult accept() {
            return new ValidationResult(true, "ok");
        }

        public static ValidationResult reject(String reason) {
            return new ValidationResult(false, reason);
        }
    }
}
