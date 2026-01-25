package edu.tier1.idv.sim;

import edu.tier1.idv.crypto.CryptoUtils;
import edu.tier1.idv.protocol.ProtocolInspector;

public final class HandshakeSimulator {
    private static final String ATTACKER_SECRET = "attacker-secret";

    private final ProtocolInspector inspector;
    private final PlatformService platformService;
    private final VerificationService verificationService;

    public HandshakeSimulator(ProtocolInspector inspector,
                              PlatformService platformService,
                              VerificationService verificationService) {
        this.inspector = inspector;
        this.platformService = platformService;
        this.verificationService = verificationService;
    }

    public SimulationReport run(boolean simulateForcedSuccess) {
        inspector.clear();
        platformService.reset();
        verificationService.reset();

        StartRequest startRequest = platformService.startSession();
        VerificationPayload payload = verificationService.processStart(startRequest);

        boolean forcedRejected = false;
        if (simulateForcedSuccess && payload != null) {
            VerificationPayload forged = forgePayload(payload);
            PlatformService.ValidationResult forcedResult =
                    platformService.receiveResult(forged, "Interceptor");
            forcedRejected = !forcedResult.accepted;
        }

        boolean accepted = false;
        if (payload != null) {
            PlatformService.ValidationResult result =
                    platformService.receiveResult(payload, "VerificationService");
            accepted = result.accepted;
        }

        return new SimulationReport(
                accepted,
                forcedRejected,
                platformService.getLastStatus(),
                platformService.getLastToken(),
                verificationService.getLastStatus(),
                verificationService.getLastRisk()
        );
    }

    private VerificationPayload forgePayload(VerificationPayload original) {
        VerificationPayload forged = new VerificationPayload(
                original.getSessionId(),
                original.getSubjectId(),
                "success",
                "unknown",
                System.currentTimeMillis(),
                original.getNonce(),
                true
        );
        forged.setSignature(CryptoUtils.hmacSha256(forged.canonicalString(), ATTACKER_SECRET));
        return forged;
    }
}
