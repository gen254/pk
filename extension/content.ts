/* Source reference for content.js (runtime). */
declare const chrome: any;

(() => {
  const allowedHosts = new Set(["localhost", "127.0.0.1"]);
  if (!allowedHosts.has(window.location.hostname)) {
    return;
  }

  injectScript();

  window.addEventListener("message", (event) => {
    if (event.source !== window) {
      return;
    }
    const data = event.data;
    if (!data || data.source !== "idv-lab") {
      return;
    }
    chrome.runtime.sendMessage({ type: "LAB_EVENT", payload: data });
  });

  function injectScript() {
    if (document.getElementById("idv-lab-injector")) {
      return;
    }
    const script = document.createElement("script");
    script.id = "idv-lab-injector";
    script.src = chrome.runtime.getURL("injector.js");
    script.type = "text/javascript";
    const parent = document.head || document.documentElement;
    parent.appendChild(script);
    script.onload = () => {
      script.remove();
    };
  }
})();
