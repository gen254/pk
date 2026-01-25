package edu.tier1.idv.protocol;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class ProtocolInspector {
    private final List<ProtocolEvent> events = new ArrayList<>();
    private ProtocolInspectorListener listener;

    public void setListener(ProtocolInspectorListener listener) {
        this.listener = listener;
    }

    public void recordEvent(ProtocolEvent event) {
        if (event == null) {
            return;
        }
        events.add(event);
        if (listener != null) {
            listener.onEvent(event);
        }
    }

    public void clear() {
        events.clear();
        if (listener != null) {
            listener.onClear();
        }
    }

    public List<ProtocolEvent> getEvents() {
        return Collections.unmodifiableList(events);
    }
}
