/* Source reference for injector.js (runtime). */
(() => {
  if ((window as any).__idvLabInjected) {
    return;
  }
  (window as any).__idvLabInjected = true;

  (window as any).idvLab = {
    sendVerificationResult(payload: any) {
      window.postMessage(
        {
          source: "idv-lab",
          type: "verification-result",
          payload
        },
        "*"
      );
    },
    sendEvent(type: string, payload: any) {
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
