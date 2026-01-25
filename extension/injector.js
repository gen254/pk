(() => {
  if (window.__idvLabInjected) {
    return;
  }
  window.__idvLabInjected = true;

  window.idvLab = {
    sendVerificationResult(payload) {
      window.postMessage(
        {
          source: "idv-lab",
          type: "verification-result",
          payload
        },
        "*"
      );
    },
    sendEvent(type, payload) {
      window.postMessage(
        {
          source: "idv-lab",
          type,
          payload
        },
        "*"
      );
    }
  };

  window.postMessage(
    {
      source: "idv-lab",
      type: "injector-ready",
      payload: { url: window.location.href }
    },
    "*"
  );
})();
