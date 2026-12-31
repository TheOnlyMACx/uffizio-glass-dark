(() => {
  const DEFAULTS = {
    enabled: true,
    fontMode: "default",
    customFont: ""
  };

  const HTML_CLASS = "uffizio-glass-dark";
  const FONT_CLASS = "uffizio-custom-font";
  const SVG_ID = "uffizio-liquid-glass-defs";
  const FLOATING_SEARCH_ID = "ug-floating-search";
  const FLOATING_RESULTS_ID = "ug-floating-results";
  const OLD_SEARCH_ATTR = "data-ug-old-search";
  let observer = null;
  let scanTimer = null;
  let currentEnabled = true;

  function injectLiquidGlassSvg() {
    if (document.getElementById(SVG_ID)) return;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.id = SVG_ID;
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "fixed";
    svg.style.width = "0";
    svg.style.height = "0";
    svg.style.pointerEvents = "none";
    svg.style.overflow = "hidden";

    svg.innerHTML = `
      <defs>
        <filter id="uffizio-liquid-refract" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="2" seed="7" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2.5" result="smoothNoise" />
          <feDisplacementMap in="SourceGraphic" in2="smoothNoise" scale="8" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    `;

    (document.documentElement || document.body).appendChild(svg);
  }

  function resolveFontFamily(settings) {
    if (settings.fontMode === "arial") {
      return 'Arial, "Helvetica Neue", Helvetica, sans-serif';
    }
    if (settings.fontMode === "custom") {
      const cleaned = (settings.customFont || "").trim().replace(/["';{}]/g, "");
      if (cleaned) {
        return `"${cleaned}", Arial, sans-serif`;
      }
    }
    return "";
  }

  function parseRgb(str) {
    if (!str) return null;
    const m = str.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4])
    };
  }

  function getLuminance({ r, g, b }) {
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  function isBrightBlue({ r, g, b, a }) {
    if (a < 0.25) return false;
    return b > 170 && b > r + 70 && b > g + 25;
  }

  function removeFloatingSearch() {
    const existing = document.getElementById(FLOATING_SEARCH_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    const results = document.getElementById(FLOATING_RESULTS_ID);
    if (results && results.parentNode) {
      results.parentNode.removeChild(results);
    }
    document.querySelectorAll(`[${OLD_SEARCH_ATTR}]`).forEach((el) => {
      el.removeAttribute(OLD_SEARCH_ATTR);
    });
  }

  function clearNormalizedSurfaces() {
    document.querySelectorAll("[data-ug-surface]").forEach((el) => {
      el.removeAttribute("data-ug-surface");
    });
    removeFloatingSearch();
  }

  function getRealSearchInput() {
    const inputs = Array.from(
      document.querySelectorAll(
        'input[placeholder*="Search for answers" i], input[type="search"], input[placeholder*="Search" i]'
      )
    );
    return inputs.find((el) => !el.closest(`#${FLOATING_SEARCH_ID}`)) || null;
  }

  function hideOriginalSearchBar(realInput) {
    if (!realInput) return;
    const container =
      realInput.closest('form, [role="search"], .search-box, .search-bar, .search-wrapper, .search-container') ||
      realInput.parentElement;
    if (container && !container.hasAttribute(OLD_SEARCH_ATTR)) {
      container.setAttribute(OLD_SEARCH_ATTR, "true");
    }
  }

  function syncDropdownResults(resultsEl, query) {
    if (!resultsEl) return;
    if (!query || !query.trim()) {
      resultsEl.innerHTML = "";
      resultsEl.classList.remove("visible");
      return;
    }

    const candidates = Array.from(
      document.querySelectorAll(
        '[role="listbox"] a, .search-results a, .search-dropdown a, .autocomplete-suggestions a, .suggestions a, .dropdown-menu a, #search-results a, [class*="search" i][class*="result" i] a, [class*="search" i][class*="drop" i] a, [class*="suggest" i] a'
      )
    ).filter((a) => !a.closest(`#${FLOATING_RESULTS_ID}`) && (a.textContent || "").trim().length > 0);

    const seen = new Set();
    const items = [];
    for (const a of candidates) {
      const href = a.getAttribute("href") || "";
      const rawLines = (a.innerText || a.textContent || "")
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const title = rawLines[0] || "";
      const subtitle = rawLines.slice(1).join(" · ");
      const key = `${href}|${title}|${subtitle}`;
      if (!seen.has(key) && title) {
        seen.add(key);
        items.push({ href, title, subtitle });
      }
    }

    if (items.length === 0) {
      resultsEl.classList.remove("visible");
      return;
    }

    const esc = (s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    resultsEl.innerHTML = items
      .map(
        (it) =>
          `<a class="ug-float-result-item" href="${it.href.replace(/"/g, "&quot;")}">` +
          `<div class="ug-float-result-title">${esc(it.title)}</div>` +
          (it.subtitle ? `<div class="ug-float-result-sub">${esc(it.subtitle)}</div>` : "") +
          `</a>`
      )
      .join("");
    resultsEl.classList.add("visible");
  }

  function injectFloatingSearch() {
    if (!currentEnabled || !document.body) return;

    const realInput = getRealSearchInput();
    if (!realInput) return;
    hideOriginalSearchBar(realInput);

    if (document.getElementById(FLOATING_SEARCH_ID)) return;

    const resultsEl = document.createElement("div");
    resultsEl.id = FLOATING_RESULTS_ID;
    resultsEl.setAttribute("role", "listbox");
    document.body.appendChild(resultsEl);

    const dock = document.createElement("form");
    dock.id = FLOATING_SEARCH_ID;
    dock.setAttribute("role", "search");
    dock.innerHTML = `
      <input
        type="text"
        class="ug-float-input"
        placeholder="Search for answers..."
        autocomplete="off"
        aria-label="Floating Search"
      />
      <button type="submit" class="ug-float-btn" aria-label="Search">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12h14"></path>
          <path d="m13 6 6 6-6 6"></path>
        </svg>
      </button>
    `;

    const floatInput = dock.querySelector(".ug-float-input");
    let lockFocusUntil = 0;
    let lockedScrollY = window.scrollY;

    const enforceFocusLock = () => {
      if (Date.now() > lockFocusUntil) return;
      if (resultsEl.matches(":hover")) return;
      if (document.activeElement !== floatInput) {
        floatInput.focus({ preventScroll: true });
      }
      if (Math.abs(window.scrollY - lockedScrollY) > 2) {
        window.scrollTo({ top: lockedScrollY, behavior: "instant" });
      }
    };

    document.addEventListener(
      "focusin",
      (e) => {
        if (Date.now() > lockFocusUntil) return;
        if (e.target === floatInput || e.target.closest(`#${FLOATING_RESULTS_ID}`)) return;
        e.stopPropagation();
        requestAnimationFrame(enforceFocusLock);
      },
      true
    );

    const syncToReal = (val) => {
      const target = getRealSearchInput();
      if (!target) return null;
      hideOriginalSearchBar(target);
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      if (setter) {
        setter.call(target, val);
      } else {
        target.value = val;
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("keyup", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
      return target;
    };

    floatInput.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") {
        e.stopPropagation();
      }
    });

    floatInput.addEventListener("input", () => {
      const val = floatInput.value;
      lockedScrollY = window.scrollY;
      lockFocusUntil = Date.now() + 900;
      syncToReal(val);
      requestAnimationFrame(enforceFocusLock);
      setTimeout(() => {
        syncDropdownResults(resultsEl, floatInput.value);
        enforceFocusLock();
      }, 180);
      setTimeout(() => {
        syncDropdownResults(resultsEl, floatInput.value);
        enforceFocusLock();
      }, 480);
    });

    floatInput.addEventListener("focus", () => {
      if (floatInput.value.trim()) {
        syncDropdownResults(resultsEl, floatInput.value);
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(`#${FLOATING_SEARCH_ID}`) && !e.target.closest(`#${FLOATING_RESULTS_ID}`)) {
        resultsEl.classList.remove("visible");
      }
    });

    dock.addEventListener("submit", (e) => {
      e.preventDefault();
      const target = syncToReal(floatInput.value);
      if (!target) return;

      const realForm = target.closest("form");
      if (realForm) {
        if (typeof realForm.requestSubmit === "function") {
          realForm.requestSubmit();
        } else {
          realForm.submit();
        }
      } else {
        target.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
        );
      }
    });

    document.body.appendChild(dock);
  }

  function normalizeLightSurfaces() {
    if (!currentEnabled || !document.body) return;
    injectFloatingSearch();

    const candidates = document.querySelectorAll(
      "div, section, header, nav, aside, main, p, blockquote, td, th, tr, ul, ol, li, span, a, button"
    );

    candidates.forEach((el) => {
      if (el.hasAttribute("data-ug-surface")) return;
      if (el.id === SVG_ID || el.closest(`#${FLOATING_SEARCH_ID}`)) return;

      const style = window.getComputedStyle(el);
      const bg = parseRgb(style.backgroundColor);
      if (!bg || bg.a < 0.18) return;

      const lum = getLuminance(bg);
      const borderLeftW = parseFloat(style.borderLeftWidth) || 0;
      const borderLeftColor = parseRgb(style.borderLeftColor);
      const hasAccentLeftBorder =
        borderLeftW >= 2 && borderLeftColor && borderLeftColor.a > 0.3 && getLuminance(borderLeftColor) < 0.8;

      if (hasAccentLeftBorder && lum > 0.55) {
        el.setAttribute("data-ug-surface", "callout");
        return;
      }

      if (isBrightBlue(bg)) {
        const rect = el.getBoundingClientRect();
        if (rect.width >= window.innerWidth * 0.65 || el.tagName === "HEADER" || el.tagName === "SECTION") {
          el.setAttribute("data-ug-surface", "banner");
        } else {
          el.setAttribute("data-ug-surface", "pill");
        }
        return;
      }

      if (lum > 0.68) {
        const rect = el.getBoundingClientRect();
        if (rect.width >= 80 && rect.height >= 24) {
          el.setAttribute("data-ug-surface", el.tagName === "HEADER" || rect.top < 240 ? "header" : "light");
        }
      }
    });
  }

  function scheduleScan() {
    if (!currentEnabled) return;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(normalizeLightSurfaces, 120);
  }

  function startObserver() {
    if (observer || !document.documentElement) return;
    observer = new MutationObserver(() => scheduleScan());
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
  }

  function applySettings(settings) {
    const root = document.documentElement;
    if (!root) return;

    currentEnabled = Boolean(settings.enabled);

    if (currentEnabled) {
      root.classList.add(HTML_CLASS);
      injectLiquidGlassSvg();
      normalizeLightSurfaces();
      startObserver();
    } else {
      root.classList.remove(HTML_CLASS);
      stopObserver();
      clearNormalizedSurfaces();
    }

    const fontFamily = resolveFontFamily(settings);
    if (fontFamily) {
      root.classList.add(FONT_CLASS);
      root.style.setProperty("--uffizio-user-font", fontFamily);
    } else {
      root.classList.remove(FONT_CLASS);
      root.style.removeProperty("--uffizio-user-font");
    }
  }

  function loadAndApply() {
    chrome.storage.sync.get(DEFAULTS, (stored) => {
      applySettings({ ...DEFAULTS, ...stored });
    });
  }

  loadAndApply();

  document.addEventListener("DOMContentLoaded", () => {
    loadAndApply();
    setTimeout(normalizeLightSurfaces, 400);
    setTimeout(normalizeLightSurfaces, 1200);
  });

  window.addEventListener("load", () => {
    normalizeLightSurfaces();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    loadAndApply();
  });
})();
