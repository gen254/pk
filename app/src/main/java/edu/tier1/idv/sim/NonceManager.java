package edu.tier1.idv.sim;

import android.util.Base64;

import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

public final class NonceManager {
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Long> usedNonces = new HashMap<>();
    private final long ttlMillis;

    public NonceManager(long ttlMillis) {
        this.ttlMillis = ttlMillis;
    }

    public synchronized String generateNonce() {
        byte[] buffer = new byte[16];
        random.nextBytes(buffer);
        return Base64.encodeToString(buffer, Base64.NO_WRAP);
    }

    public synchronized boolean isFresh(String nonce, long nowMillis) {
        if (nonce == null || nonce.isEmpty()) {
            return false;
        }
        prune(nowMillis);
        if (usedNonces.containsKey(nonce)) {
            return false;
        }
        usedNonces.put(nonce, nowMillis);
        return true;
    }

    private void prune(long nowMillis) {
        Iterator<Map.Entry<String, Long>> iterator = usedNonces.entrySet().iterator();
        while (iterator.hasNext()) {
            Map.Entry<String, Long> entry = iterator.next();
            if (nowMillis - entry.getValue() > ttlMillis) {
                iterator.remove();
            }
        }
    }
}
