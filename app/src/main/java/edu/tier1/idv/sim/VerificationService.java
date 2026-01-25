package edu.tier1.idv.sim;

import java.util.LinkedHashMap;
import java.util.Map;

import edu.tier1.idv.crypto.CryptoUtils;
import edu.tier1.idv.protocol.ProtocolEvent;
import edu.tier1.idv.protocol.ProtocolInspector;

public final class VerificationService {
    private static final String SERVICE_NAME = "VerificationService";

    private final ProtocolInspector inspector;
    private final OutlierAi outlierAi;
    private final String sharedSecret;
    private int subjectCounter = 0;

    private String lastStatus = "Idle";
    private String lastRisk = "unknown";

    public VerificationService(ProtocolInspector inspector, String sharedSecret) {
        this.inspector = inspector;
        this.sharedSecret = sharedSecret;
        this.outlierAi = new OutlierAi();
    }

    public VerificationPayload processStart(StartRequest request) {
        if (request == null) {
            lastStatus = "Error: missing start request";
            lastRisk = "unknown";
            return null;
        }

        String subjectId = "subject-" + (++subjectCounter);
        emitStageEvent("Platform", SERVICE_NAME, "/id-upload", request,
                "document=passport;quality=high", "received");
        emitStageEvent("Platform", SERVICE_NAME, "/biometric-scan", request,
                "liveness=pass;match=0.97", "received");

        OutlierAi.Assessment assessment = outlierAi.assess(request.getSessionId(), subjectId);
        lastRisk = assessment.getRiskLevel() + " (" + assessment.getReason() + ")";

        VerificationPayload payload = new VerificationPayload(
                request.getSessionId(),
                subjectId,
                "success",
                assessment.getRiskLevel(),
                System.currentTimeMillis(),
                request.getNonce(),
                false
        );
        String signature = CryptoUtils.hmacSha256(payload.canonicalString(), sharedSecret);
        payload.setSignature(signature);

        emitStageEvent(SERVICE_NAME, "Platform", "/result", request,
                payload.toBodyString(), "signed");

        lastStatus = "Verification complete (status=success)";
        return payload;
    }

    public String getLastStatus() {
        return lastStatus;
    }

    public String getLastRisk() {
        return lastRisk;
    }

    public void reset() {
        lastStatus = "Idle";
        lastRisk = "unknown";
    }

    private void emitStageEvent(String source,
                                String destination,
                                String endpoint,
                                StartRequest request,
                                String body,
                                String outcome) {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("X-Session", request.getSessionId());
        headers.put("X-Nonce", request.getNonce());
        headers.put("X-Timestamp", String.valueOf(System.currentTimeMillis()));
        ProtocolEvent event = new ProtocolEvent(
                System.currentTimeMillis(),
                source,
                destination,
                "POST",
                endpoint,
                headers,
                body,
                outcome
        );
        inspector.recordEvent(event);
    }
}
