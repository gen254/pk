package edu.tier1.idv.sim;

public final class OutlierAi {
    public static final class Assessment {
        private final String riskLevel;
        private final String reason;

        private Assessment(String riskLevel, String reason) {
            this.riskLevel = riskLevel;
            this.reason = reason;
        }

        public String getRiskLevel() {
            return riskLevel;
        }

        public String getReason() {
            return reason;
        }
    }

    public Assessment assess(String sessionId, String subjectId) {
        int hash = Math.abs((sessionId + ":" + subjectId).hashCode());
        int bucket = hash % 3;
        if (bucket == 0) {
            return new Assessment("low", "baseline match to expected profile");
        }
        if (bucket == 1) {
            return new Assessment("elevated", "device telemetry outlier detected");
        }
        return new Assessment("high", "biometric variance above threshold");
    }
}
