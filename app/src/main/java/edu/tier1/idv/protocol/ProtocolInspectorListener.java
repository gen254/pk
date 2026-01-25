package edu.tier1.idv.protocol;

public interface ProtocolInspectorListener {
    void onEvent(ProtocolEvent event);

    void onClear();
}
