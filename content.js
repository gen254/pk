(() => {
  "use strict";

  const MODAL_SELECTORS = [
    "dialog",
    "[role='dialog']",
    "[role='alertdialog']",
    "[aria-modal='true']",
    "[class*='modal']",
    "[class*='popup']",
    "[class*='overlay']",
    "[class*='backdrop']",
    "[id*='modal']",
    "[id*='popup']",
    "[id*='overlay']",
    ".ReactModalPortal",
    ".ReactModal__Overlay",
    ".MuiDialog-root",
    ".chakra-modal__overlay",
    ".ant-modal-wrap"
  ].join(",");

  const BLOCKED_TEXT_PATTERNS = [
    /complete a quick identity check/i,
    /phone verification/i,
    /verify with sms/i,
    /confirm your identity/i
  ];

  const SCROLL_LOCK_CLASSES = [
    "modal-open",
    "no-scroll",
    "overflow-hidden",
    "ReactModal__Body--open",
    "ReactModal__Html--open"
  ];

  const BLOCK_MARKER = "data-popup-blocked-by-extension";
  let scanScheduled = false;

  function getNumber(value) {
    const numeric = Number.parseFloat(value);
    return Number.isFinite(numeric) ? numeric : 0;
  }

  function getZIndex(element) {
    return getNumber(window.getComputedStyle(element).zIndex);
  }

  function isVisible(element) {
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function coversLargeArea(element) {
    const rect = element.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth, 1);
    const viewportHeight = Math.max(window.innerHeight, 1);

    const widthRatio = rect.width / viewportWidth;
    const heightRatio = rect.height / viewportHeight;
    const areaRatio = (rect.width * rect.height) / (viewportWidth * viewportHeight);

    return areaRatio > 0.35 || (widthRatio > 0.85 && heightRatio > 0.55);
  }

  function looksLikeBackdrop(element) {
    const style = window.getComputedStyle(element);
    if (!["fixed", "absolute"].includes(style.position)) {
      return false;
    }
    if (!coversLargeArea(element)) {
      return false;
    }
    if (getZIndex(element) < 20) {
      return false;
    }

    const hasBackdropEffect = style.backdropFilter && style.backdropFilter !== "none";
    const hasVisibleBackground =
      style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      style.backgroundImage !== "none" ||
      getNumber(style.opacity) < 1;

    return hasBackdropEffect || hasVisibleBackground;
  }

  function looksLikeCenteredModal(element) {
    const style = window.getComputedStyle(element);
    if (!["fixed", "absolute", "sticky"].includes(style.position)) {
      return false;
    }
    if (getZIndex(element) < 80) {
      return false;
    }
    if (!isVisible(element)) {
      return false;
    }

    const rect = element.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth, 1);
    const viewportHeight = Math.max(window.innerHeight, 1);

    if (rect.width < 220 || rect.height < 120) {
      return false;
    }

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const centeredX = centerX > viewportWidth * 0.2 && centerX < viewportWidth * 0.8;
    const centeredY = centerY > viewportHeight * 0.15 && centerY < viewportHeight * 0.85;

    return centeredX && centeredY;
  }

  function hasBlockedText(element) {
    const text = (element.innerText || element.textContent || "").slice(0, 3000);
    if (!text) {
      return false;
    }
    return BLOCKED_TEXT_PATTERNS.some((pattern) => pattern.test(text));
  }

  function hideElement(element) {
    if (!(element instanceof HTMLElement)) {
      return;
    }
    if (element.hasAttribute(BLOCK_MARKER)) {
      return;
    }

    element.setAttribute(BLOCK_MARKER, "true");
    element.style.setProperty("display", "none", "important");
    element.style.setProperty("visibility", "hidden", "important");
    element.style.setProperty("opacity", "0", "important");
    element.style.setProperty("pointer-events", "none", "important");
  }

  function unlockPageScroll() {
    const html = document.documentElement;
    const body = document.body;

    if (html) {
      html.style.setProperty("overflow", "auto", "important");
      html.style.setProperty("position", "static", "important");
    }
    if (body) {
      body.style.setProperty("overflow", "auto", "important");
      body.style.setProperty("position", "static", "important");
      body.style.setProperty("padding-right", "0px", "important");
      SCROLL_LOCK_CLASSES.forEach((name) => body.classList.remove(name));
    }
  }

  function hideRelatedLayers(element) {
    hideElement(element);

    let current = element.parentElement;
    let depth = 0;
    while (current && current !== document.body && depth < 4) {
      if (looksLikeCenteredModal(current) || looksLikeBackdrop(current)) {
        hideElement(current);
      }
      current = current.parentElement;
      depth += 1;
    }
  }

  function collectCandidates() {
    const candidates = new Set();

    for (const element of document.querySelectorAll(MODAL_SELECTORS)) {
      candidates.add(element);
    }

    for (const element of document.querySelectorAll("body > *")) {
      if (looksLikeBackdrop(element) || looksLikeCenteredModal(element)) {
        candidates.add(element);
      }
    }

    return candidates;
  }

  function scanAndBlock() {
    const candidates = collectCandidates();
    let blockedCount = 0;

    for (const element of candidates) {
      if (!(element instanceof HTMLElement)) {
        continue;
      }
      if (!isVisible(element)) {
        continue;
      }

      const shouldBlock =
        hasBlockedText(element) ||
        looksLikeBackdrop(element) ||
        looksLikeCenteredModal(element) ||
        element.matches(MODAL_SELECTORS);

      if (shouldBlock) {
        hideRelatedLayers(element);
        blockedCount += 1;
      }
    }

    if (blockedCount > 0) {
      unlockPageScroll();
    }
  }

  function scheduleScan() {
    if (scanScheduled) {
      return;
    }
    scanScheduled = true;
    window.requestAnimationFrame(() => {
      scanScheduled = false;
      scanAndBlock();
    });
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
        scheduleScan();
        return;
      }
      if (mutation.type === "attributes") {
        scheduleScan();
        return;
      }
    }
  });

  function start() {
    scanAndBlock();
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "style", "open", "aria-hidden", "aria-modal"]
    });
    window.setInterval(scanAndBlock, 1200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
