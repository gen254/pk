package edu.tier1.idv.sim;

public final class VerificationPayload {
    private final String sessionId;
    private final String subjectId;
    private final String status;
    private final String riskLevel;
    private final long issuedAtMs;
    private final String nonce;
    private final boolean forced;
    private String signature;

    public VerificationPayload(String sessionId,
                               String subjectId,
                               String status,
                               String riskLevel,
                               long issuedAtMs,
                               String nonce,
                               boolean forced) {
        this.sessionId = sessionId;
        this.subjectId = subjectId;
        this.status = status;
        this.riskLevel = riskLevel;
        this.issuedAtMs = issuedAtMs;
        this.nonce = nonce;
        this.forced = forced;
    }

    public String getSessionId() {
        return sessionId;
    }

    public String getSubjectId() {
        return subjectId;
    }

    public String getStatus() {
        return status;
    }

    public String getRiskLevel() {
        return riskLevel;
    }

    public long getIssuedAtMs() {
        return issuedAtMs;
    }

    public String getNonce() {
        return nonce;
    }

    public boolean isForced() {
        return forced;
    }

    public String getSignature() {
        return signature;
    }

    public void setSignature(String signature) {
        this.signature = signature;
    }

    public String canonicalString() {
        return "sessionId=" + sessionId
                + ";subjectId=" + subjectId
                + ";status=" + status
                + ";riskLevel=" + riskLevel
                + ";issuedAtMs=" + issuedAtMs
                + ";nonce=" + nonce
                + ";forced=" + forced;
    }

    public String toBodyString() {
        return canonicalString() + ";signature=" + signature;
    }
}
