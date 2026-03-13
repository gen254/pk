(() => {
  "use strict";

  const BLOCK_MARKER = "data-popup-blocked-by-extension";
  const SCROLL_LOCK_CLASSES = [
    "modal-open",
    "no-scroll",
    "overflow-hidden",
    "ReactModal__Body--open",
    "ReactModal__Html--open"
  ];
  const TARGET_PHRASES = [
    "complete a quick identity check",
    "confirm your identity in two steps using your government-issued id",
    "phone verification",
    "verify with sms"
  ];
  const observedRoots = new WeakSet();
  let scanScheduled = false;

  function normalizeText(value) {
    return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function getNumber(value) {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || getNumber(style.opacity) === 0) {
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

    const style = window.getComputedStyle(element);
    const hasPanelBackground =
      style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      style.backgroundImage !== "none" ||
      getNumber(style.borderRadius) > 0;

    return hasPanelBackground;
  }

  function looksLikeBackdrop(element) {
    if (!isVisible(element) || !(element instanceof HTMLElement)) {
      return false;
    }
    const style = window.getComputedStyle(element);
    if (!["fixed", "absolute"].includes(style.position)) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    const vw = Math.max(window.innerWidth, 1);
    const vh = Math.max(window.innerHeight, 1);
    const area = rect.width * rect.height;
    const ratio = area / (vw * vh);
    if (ratio < 0.35) {
      return false;
    }

    const darkBg = style.backgroundColor !== "rgba(0, 0, 0, 0)";
    const blur = style.backdropFilter && style.backdropFilter !== "none";
    const translucent = getNumber(style.opacity) < 1;
    return darkBg || blur || translucent;
  }

  function hideElement(element) {
    if (!(element instanceof HTMLElement) || element === document.body || element === document.documentElement) {
      return false;
    }
    if (element.hasAttribute(BLOCK_MARKER)) {
      return false;
    }

    element.setAttribute(BLOCK_MARKER, "true");
    element.style.setProperty("display", "none", "important");
    element.style.setProperty("visibility", "hidden", "important");
    element.style.setProperty("opacity", "0", "important");
    element.style.setProperty("pointer-events", "none", "important");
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

  function hideBackdropsNearPopup(popupElement) {
    const popupRect = popupElement.getBoundingClientRect();
    const popupArea = popupRect.width * popupRect.height;
    for (const element of document.querySelectorAll("body *")) {
      if (!(element instanceof HTMLElement) || element === popupElement) {
        continue;
      }
      if (!looksLikeBackdrop(element)) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      const coversPopup =
        rect.left <= popupRect.left &&
        rect.top <= popupRect.top &&
        rect.right >= popupRect.right &&
        rect.bottom >= popupRect.bottom;
      const areaLargeEnough = rect.width * rect.height > popupArea;
      if (coversPopup || areaLargeEnough) {
        hideElement(element);
      }
    }
  }

  function unlockScroll() {
    const html = document.documentElement;
    const body = document.body;

    if (html) {
      html.style.setProperty("overflow", "auto", "important");
      html.style.setProperty("position", "static", "important");
    }
    if (body) {
      body.style.setProperty("overflow", "auto", "important");
      body.style.setProperty("position", "static", "important");
      body.style.setProperty("padding-right", "0", "important");
      SCROLL_LOCK_CLASSES.forEach((name) => body.classList.remove(name));
    }
  }

  function blockIdentityPopup() {
    const phraseElements = findPhraseElements();
    let removed = 0;

    for (const phraseElement of phraseElements) {
      const popup = findPopupContainer(phraseElement);
      if (!popup) {
        continue;
      }

      if (hideElement(popup)) {
        removed += 1;
      }

      let parent = parentElementAcrossShadow(popup);
      let depth = 0;
      while (parent && parent !== document.body && depth < 6) {
        if (looksLikePopupCard(parent) || looksLikeBackdrop(parent)) {
          if (hideElement(parent)) {
            removed += 1;
          }
        }
        parent = parentElementAcrossShadow(parent);
        depth += 1;
      }

      hideBackdropsNearPopup(popup);
    }

    if (removed > 0) {
      unlockScroll();
      console.info("[Popup Blocker] Removed identity popup layers:", removed);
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
      blockIdentityPopup();
    });
  }

  function start() {
    blockIdentityPopup();
    observeRoot(document);
    window.setInterval(blockIdentityPopup, 900);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
