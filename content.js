(() => {
  "use strict";

  const CLICKED_MARKER = "data-popup-verification-clicked";
  const TARGET_PHRASES = [
    "complete a quick identity check",
    "confirm your identity in two steps using your government-issued id",
    "phone verification",
    "verify with sms"
  ];
  const VERIFY_BUTTON_PATTERNS = [
    /^verify$/i,
    /verify with sms/i,
    /start verification/i,
    /continue/i
  ];

  const observedRoots = new WeakSet();
  let scanScheduled = false;

  function normalizeText(value) {
    return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function containsTargetPhrase(text) {
    if (!text) {
      return false;
    }
    const normalized = normalizeText(text);
    return TARGET_PHRASES.some((phrase) => normalized.includes(phrase));
  }

  function looksLikePopupCard(element) {
    if (!isVisible(element)) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    const vw = Math.max(window.innerWidth, 1);
    const vh = Math.max(window.innerHeight, 1);
    if (rect.width < 220 || rect.height < 100) {
      return false;
    }
    if (rect.width > vw * 0.98 || rect.height > vh * 0.98) {
      return false;
    }
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const centered = centerX > vw * 0.15 && centerX < vw * 0.85 && centerY > vh * 0.1 && centerY < vh * 0.9;
    if (!centered) {
      return false;
    }

    return true;
  }

  function parentElementAcrossShadow(element) {
    if (!element) {
      return null;
    }
    if (element.parentElement) {
      return element.parentElement;
    }
    const root = element.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
  }

  function findPopupContainer(seedElement) {
    let current = seedElement;
    let fallback = null;
    let depth = 0;

    while (current && depth < 14) {
      if (current instanceof HTMLElement && isVisible(current)) {
        fallback = fallback || current;
        if (looksLikePopupCard(current)) {
          return current;
        }
      }
      current = parentElementAcrossShadow(current);
      depth += 1;
    }

    return fallback;
  }

  function getControlText(element) {
    if (!(element instanceof HTMLElement)) {
      return "";
    }
    const aria = element.getAttribute("aria-label") || "";
    const value = "value" in element ? element.value : "";
    return normalizeText(`${element.innerText || element.textContent || ""} ${aria} ${value}`);
  }

  function isClickableControl(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    if (!isVisible(element)) {
      return false;
    }
    if (element.matches("button, a[href], [role='button'], input[type='button'], input[type='submit']")) {
      return true;
    }
    if (typeof element.onclick === "function") {
      return true;
    }
    if (element.tabIndex >= 0) {
      return true;
    }
    return false;
  }

  function findVerifyControl(popupElement) {
    const searchRoots = [popupElement];
    let ancestor = parentElementAcrossShadow(popupElement);
    let depth = 0;
    while (ancestor && depth < 3) {
      searchRoots.push(ancestor);
      ancestor = parentElementAcrossShadow(ancestor);
      depth += 1;
    }

    for (const root of searchRoots) {
      if (!(root instanceof HTMLElement)) {
        continue;
      }
      const controls = root.querySelectorAll(
        "button, a[href], [role='button'], input[type='button'], input[type='submit']"
      );
      for (const control of controls) {
        if (!isClickableControl(control)) {
          continue;
        }
        const controlText = getControlText(control);
        if (VERIFY_BUTTON_PATTERNS.some((pattern) => pattern.test(controlText))) {
          return control;
        }
      }
    }
    return null;
  }

  function clickVerifyControl(control) {
    if (!(control instanceof HTMLElement)) {
      return false;
    }
    if (control.hasAttribute(CLICKED_MARKER)) {
      return false;
    }
    control.setAttribute(CLICKED_MARKER, "true");

    control.scrollIntoView({ block: "center", inline: "center", behavior: "auto" });
    control.focus({ preventScroll: true });
    control.click();

    console.info("[Verification Assistant] Clicked verify control.");
    return true;
  }

  function collectOpenShadowRoots(startRoot, collector) {
    if (!(startRoot instanceof Document || startRoot instanceof ShadowRoot)) {
      return;
    }
    collector.add(startRoot);

    const elements = startRoot.querySelectorAll("*");
    for (const element of elements) {
      if (element.shadowRoot) {
        collectOpenShadowRoots(element.shadowRoot, collector);
      }
    }
  }

  function findPhraseElements() {
    const roots = new Set();
    collectOpenShadowRoots(document, roots);

    const hitElements = new Set();

    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const text = normalizeText(node.textContent);
        if (containsTargetPhrase(text) && node.parentElement) {
          hitElements.add(node.parentElement);
        }
        node = walker.nextNode();
      }
    }

    return hitElements;
  }

  function runVerificationAssistant() {
    const phraseElements = findPhraseElements();
    let clicked = 0;

    for (const phraseElement of phraseElements) {
      const popup = findPopupContainer(phraseElement);
      if (!popup) {
        continue;
      }
      const verifyControl = findVerifyControl(popup);
      if (verifyControl && clickVerifyControl(verifyControl)) {
        clicked += 1;
      }
    }

    if (clicked > 0) {
      console.info("[Verification Assistant] Verify actions triggered:", clicked);
    }
  }

  function observeRoot(root) {
    if (!(root instanceof Document || root instanceof ShadowRoot) || observedRoots.has(root)) {
      return;
    }
    observedRoots.add(root);

    const observer = new MutationObserver((mutations) => {
      let shouldScan = false;
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          for (const node of mutation.addedNodes) {
            if (node instanceof HTMLElement && node.shadowRoot) {
              observeRoot(node.shadowRoot);
            }
          }
          shouldScan = true;
        } else if (mutation.type === "attributes") {
          shouldScan = true;
        }
      }
      if (shouldScan) {
        scheduleScan();
      }
    });

    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "style", "open", "aria-hidden", "aria-modal"]
    });

    const allElements = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const element of allElements) {
      if (element.shadowRoot) {
        observeRoot(element.shadowRoot);
      }
    }
  }

  function scheduleScan() {
    if (scanScheduled) {
      return;
    }
    scanScheduled = true;
    window.requestAnimationFrame(() => {
      scanScheduled = false;
      runVerificationAssistant();
    });
  }

  function start() {
    runVerificationAssistant();
    observeRoot(document);
    window.setInterval(runVerificationAssistant, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
