package edu.tier1.idv;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

import edu.tier1.idv.protocol.ProtocolEvent;
import edu.tier1.idv.protocol.ProtocolInspector;
import edu.tier1.idv.protocol.ProtocolInspectorListener;
import edu.tier1.idv.sim.HandshakeSimulator;
import edu.tier1.idv.sim.PlatformService;
import edu.tier1.idv.sim.SimulationReport;
import edu.tier1.idv.sim.VerificationService;

public class MainActivity extends Activity {
    private static final String SHARED_SECRET = "idv-shared-secret";
    private static final String PLATFORM_TOKEN_SECRET = "platform-token-secret";

    private ProtocolInspector inspector;
    private HandshakeSimulator simulator;

    private TextView platformStatusText;
    private TextView platformTokenText;
    private TextView platformForcedText;
    private TextView verificationStatusText;
    private TextView verificationRiskText;
    private TextView inspectorLogText;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        platformStatusText = findViewById(R.id.platformStatusText);
        platformTokenText = findViewById(R.id.platformTokenText);
        platformForcedText = findViewById(R.id.platformForcedText);
        verificationStatusText = findViewById(R.id.verificationStatusText);
        verificationRiskText = findViewById(R.id.verificationRiskText);
        inspectorLogText = findViewById(R.id.inspectorLogText);

        Button runHandshakeButton = findViewById(R.id.runHandshakeButton);
        Button runForcedButton = findViewById(R.id.runForcedButton);
        Button resetButton = findViewById(R.id.resetButton);

        inspector = new ProtocolInspector();
        PlatformService platformService = new PlatformService(
                inspector,
                SHARED_SECRET,
                PLATFORM_TOKEN_SECRET
        );
        VerificationService verificationService = new VerificationService(
                inspector,
                SHARED_SECRET
        );
        simulator = new HandshakeSimulator(inspector, platformService, verificationService);

        inspector.setListener(new ProtocolInspectorListener() {
            @Override
            public void onEvent(ProtocolEvent event) {
                inspectorLogText.append(event.toMultilineString());
                inspectorLogText.append("\n");
            }

            @Override
            public void onClear() {
                inspectorLogText.setText("");
            }
        });

        runHandshakeButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                runSimulation(false);
            }
        });

        runForcedButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                runSimulation(true);
            }
        });

        resetButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                resetUi();
                inspector.clear();
            }
        });

        resetUi();
    }

    private void runSimulation(boolean simulateForced) {
        SimulationReport report = simulator.run(simulateForced);
        platformStatusText.setText(report.getPlatformStatus());
        platformTokenText.setText(report.getPlatformToken());
        verificationStatusText.setText(report.getVerificationStatus());
        verificationRiskText.setText(report.getVerificationRisk());

        if (simulateForced) {
            String forcedStatus = report.isForcedAttemptRejected()
                    ? "Forced attempt rejected"
                    : "Forced attempt accepted (unexpected)";
            platformForcedText.setText(forcedStatus);
        } else {
            platformForcedText.setText("Forced attempt not simulated");
        }
    }

    private void resetUi() {
        platformStatusText.setText("Idle");
        platformTokenText.setText("none");
        platformForcedText.setText("Forced attempt not simulated");
        verificationStatusText.setText("Idle");
        verificationRiskText.setText("unknown");
    }
}
