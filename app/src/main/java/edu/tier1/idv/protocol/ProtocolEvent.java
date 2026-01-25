package edu.tier1.idv.protocol;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

public final class ProtocolEvent {
    private final long timestampMs;
    private final String source;
    private final String destination;
    private final String method;
    private final String endpoint;
    private final Map<String, String> headers;
    private final String body;
    private final String outcome;

    public ProtocolEvent(long timestampMs,
                         String source,
                         String destination,
                         String method,
                         String endpoint,
                         Map<String, String> headers,
                         String body,
                         String outcome) {
        this.timestampMs = timestampMs;
        this.source = source;
        this.destination = destination;
        this.method = method;
        this.endpoint = endpoint;
        this.headers = headers == null ? new LinkedHashMap<>() : new LinkedHashMap<>(headers);
        this.body = body == null ? "" : body;
        this.outcome = outcome == null ? "" : outcome;
    }

    public String toMultilineString() {
        StringBuilder builder = new StringBuilder();
        builder.append("[")
                .append(formatTimestamp(timestampMs))
                .append("] ")
                .append(source)
                .append(" -> ")
                .append(destination)
                .append(" ")
                .append(method)
                .append(" ")
                .append(endpoint)
                .append("\n");
        if (!headers.isEmpty()) {
            builder.append("  Headers: ");
            boolean first = true;
            for (Map.Entry<String, String> entry : headers.entrySet()) {
                if (!first) {
                    builder.append(", ");
                }
                builder.append(entry.getKey())
                        .append("=")
                        .append(entry.getValue());
                first = false;
            }
            builder.append("\n");
        }
        builder.append("  Body: ").append(body).append("\n");
        builder.append("  Outcome: ").append(outcome).append("\n");
        return builder.toString();
    }

    private String formatTimestamp(long timestampMs) {
        SimpleDateFormat formatter = new SimpleDateFormat("HH:mm:ss.SSS", Locale.US);
        return formatter.format(new Date(timestampMs));
    }
}
