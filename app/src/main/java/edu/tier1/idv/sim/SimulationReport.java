package edu.tier1.idv.sim;

public final class SimulationReport {
    private final boolean verificationAccepted;
    private final boolean forcedAttemptRejected;
    private final String platformStatus;
    private final String platformToken;
    private final String verificationStatus;
    private final String verificationRisk;

    public SimulationReport(boolean verificationAccepted,
                            boolean forcedAttemptRejected,
                            String platformStatus,
                            String platformToken,
                            String verificationStatus,
                            String verificationRisk) {
        this.verificationAccepted = verificationAccepted;
        this.forcedAttemptRejected = forcedAttemptRejected;
        this.platformStatus = platformStatus;
        this.platformToken = platformToken;
        this.verificationStatus = verificationStatus;
        this.verificationRisk = verificationRisk;
    }

    public boolean isVerificationAccepted() {
        return verificationAccepted;
    }

    public boolean isForcedAttemptRejected() {
        return forcedAttemptRejected;
    }

    public String getPlatformStatus() {
        return platformStatus;
    }

    public String getPlatformToken() {
        return platformToken;
    }

    public String getVerificationStatus() {
        return verificationStatus;
    }

    public String getVerificationRisk() {
        return verificationRisk;
    }
}
