(() => {
  const DEFAULTS = {
    enabled: true,
    themeMode: "dark",
    fontMode: "default",
    customFont: "",
    widthMode: "original"
  };

  const HTML_CLASS = "uffizio-glass-dark";
  const LIGHT_CLASS = "uffizio-glass-light";
  const FONT_CLASS = "uffizio-custom-font";
  const SVG_ID = "uffizio-liquid-glass-defs";
  const FLOATING_SEARCH_ID = "ug-floating-search";
  const FLOATING_RESULTS_ID = "ug-floating-results";
  const FLOATING_LANG_ID = "ug-floating-lang";
  const FLOATING_LANG_MENU_ID = "ug-floating-lang-menu";
  const FLOATING_THEME_ID = "ug-floating-theme";
  const SCROLL_CONTROLS_ID = "ug-scroll-controls";
  const OLD_SEARCH_ATTR = "data-ug-old-search";
  const OLD_LANG_ATTR = "data-ug-old-lang";
  const TOPIC_STORE_KEY = "ug_topic_articles_v1";
  const NEW_BADGE_CLASS = "ug-new-badge";
  let topicBadgeTimer = null;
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
    const scrollCtrl = document.getElementById(SCROLL_CONTROLS_ID);
    if (scrollCtrl && scrollCtrl.parentNode) {
      scrollCtrl.parentNode.removeChild(scrollCtrl);
    }
    const langBtn = document.getElementById(FLOATING_LANG_ID);
    if (langBtn && langBtn.parentNode) {
      langBtn.parentNode.removeChild(langBtn);
    }
    const langMenu = document.getElementById(FLOATING_LANG_MENU_ID);
    if (langMenu && langMenu.parentNode) {
      langMenu.parentNode.removeChild(langMenu);
    }
    const themeBtn = document.getElementById(FLOATING_THEME_ID);
    if (themeBtn && themeBtn.parentNode) {
      themeBtn.parentNode.removeChild(themeBtn);
    }
    document.querySelectorAll(`[${OLD_SEARCH_ATTR}]`).forEach((el) => {
      el.removeAttribute(OLD_SEARCH_ATTR);
    });
    document.querySelectorAll(`[${OLD_LANG_ATTR}]`).forEach((el) => {
      el.removeAttribute(OLD_LANG_ATTR);
    });
  }

  function injectFloatingLangSwitcher() {
    if (!currentEnabled || !document.body) return;
    if (document.getElementById(FLOATING_LANG_ID)) return;

    const langContainers = Array.from(
      document.querySelectorAll('[class*="lang" i], [class*="language" i]')
    ).filter((el) => !el.closest(`#${FLOATING_LANG_ID}`) && !el.closest(`#${FLOATING_LANG_MENU_ID}`));

    const ignoredLabels = new Set([
      "tickets",
      "knowledge base",
      "sign out",
      "customer portal",
      "www.uffizio.com"
    ]);
    const isIgnoredLink = (label, href) => {
      const lower = label.toLowerCase();
      if (ignoredLabels.has(lower)) return true;
      if (/\/tickets\b|\/knowledge\/?$|\/_hcms\/mem\/logout/i.test(href)) return true;
      return false;
    };

    const items = [];
    const seen = new Set();
    langContainers.forEach((container) => {
      container.querySelectorAll("a[href]").forEach((a) => {
        const label = (a.textContent || "").trim();
        const href = a.href;
        if (!label || !href || href.startsWith("javascript:")) return;
        if (isIgnoredLink(label, href)) return;
        const key = `${label}|${href}`;
        if (seen.has(key)) return;
        seen.add(key);
        items.push({ label, href });
      });
    });

    // Always include an English option to easily switch back
    const hasEnglish = items.some((it) => /^english\b/i.test(it.label));
    if (!hasEnglish) {
      const strippedPath = window.location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/|$)/i, "") || "/knowledge";
      items.unshift({
        label: "English",
        href: `${window.location.origin}${strippedPath}${window.location.search}`
      });
    }

    if (!items.length) return;

    // Hide the original top language switcher elements without hiding header nav links
    langContainers.forEach((el) => {
      const hasNavLinks = Array.from(el.querySelectorAll("a[href]")).some((a) =>
        isIgnoredLink((a.textContent || "").trim(), a.href)
      );
      if (!hasNavLinks) {
        el.setAttribute(OLD_LANG_ATTR, "true");
        return;
      }
      // Container also holds nav links: hide only the nested language switcher/links
      el.querySelectorAll("a[href]").forEach((a) => {
        if (!isIgnoredLink((a.textContent || "").trim(), a.href)) {
          const itemWrap = a.closest("li");
          if (itemWrap && !Array.from(itemWrap.querySelectorAll("a[href]")).some((x) => isIgnoredLink((x.textContent || "").trim(), x.href))) {
            itemWrap.setAttribute(OLD_LANG_ATTR, "true");
          } else {
            a.setAttribute(OLD_LANG_ATTR, "true");
          }
        }
      });
      el.querySelectorAll('[class*="lang_switcher" i], [class*="language-switcher" i], [class*="lang-switcher" i], [class*="globe" i]').forEach((sw) => {
        sw.setAttribute(OLD_LANG_ATTR, "true");
      });
    });

    const menu = document.createElement("div");
    menu.id = FLOATING_LANG_MENU_ID;
    menu.setAttribute("role", "menu");
    items.forEach(({ label, href }) => {
      const link = document.createElement("a");
      link.href = href;
      link.className = "ug-float-lang-item";
      link.textContent = label;
      menu.appendChild(link);
    });
    document.body.appendChild(menu);

    const btn = document.createElement("button");
    btn.id = FLOATING_LANG_ID;
    btn.type = "button";
    btn.setAttribute("aria-label", "Change language");
    btn.setAttribute("title", "Language");
    btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const isOpen = menu.classList.toggle("visible");
      if (isOpen) {
        const rect = btn.getBoundingClientRect();
        menu.style.left = `${Math.max(12, rect.left)}px`;
        menu.style.bottom = `${window.innerHeight - rect.top + 10}px`;
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(`#${FLOATING_LANG_ID}`) && !e.target.closest(`#${FLOATING_LANG_MENU_ID}`)) {
        menu.classList.remove("visible");
      }
    });

    document.body.appendChild(btn);
  }

  function injectScrollControls() {
    if (!currentEnabled || !document.body) return;
    if (document.getElementById(SCROLL_CONTROLS_ID)) return;

    const wrap = document.createElement("div");
    wrap.id = SCROLL_CONTROLS_ID;
    wrap.innerHTML = `
      <button type="button" class="ug-scroll-btn" data-dir="top" aria-label="Scroll to top" title="Scroll to top">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 19V5"></path>
          <path d="m5 12 7-7 7 7"></path>
        </svg>
      </button>
      <button type="button" class="ug-scroll-btn" data-dir="bottom" aria-label="Scroll to bottom" title="Scroll to bottom">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 5v14"></path>
          <path d="m19 12-7 7-7-7"></path>
        </svg>
      </button>
    `;

    wrap.querySelector('[data-dir="top"]').addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    wrap.querySelector('[data-dir="bottom"]').addEventListener("click", () => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
    });

    document.body.appendChild(wrap);
  }

  function injectThemeToggleButton() {
    if (!currentEnabled || !document.body) return;
    let btn = document.getElementById(FLOATING_THEME_ID);
    const isLight = document.documentElement.classList.contains(LIGHT_CLASS);
    const sunSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
    const moonSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;

    if (!btn) {
      btn = document.createElement("button");
      btn.id = FLOATING_THEME_ID;
      btn.type = "button";
      btn.setAttribute("aria-label", "Toggle dark/light theme");
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nextMode = document.documentElement.classList.contains(LIGHT_CLASS) ? "dark" : "light";
        chrome.storage.sync.set({ themeMode: nextMode });
      });
      document.body.appendChild(btn);
    }

    btn.innerHTML = isLight ? moonSvg : sunSvg;
    btn.setAttribute("title", isLight ? "Switch to Dark Theme" : "Switch to Light Theme");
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
        [
          'input[type="search"]',
          'input[name="term"]',
          'input[name="q"]',
          'input[name="query"]',
          'input[name*="search" i]',
          'input[id*="search" i]',
          'input[class*="search" i]',
          '[role="search"] input',
          'form[action*="search" i] input[type="text"]',
          '.search input',
          '.search-box input',
          '.search-bar input',
          '.search-wrapper input',
          '.search-container input',
          '.kb-search input',
          'input[placeholder*="Search" i]',
          'input[placeholder*="Cari" i]',
          'input[placeholder*="Buscar" i]',
          'input[placeholder*="Rechercher" i]',
          'input[placeholder*="Suche" i]',
          'input[placeholder*="Pesquisar" i]'
        ].join(", ")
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
      const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
      const setter = desc ? desc.set : null;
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

    document.addEventListener(
      "keydown",
      (e) => {
        if (!currentEnabled) return;
        if (e.ctrlKey && !e.altKey && !e.metaKey && e.code === "Space") {
          e.preventDefault();
          e.stopPropagation();
          floatInput.focus({ preventScroll: true });
          floatInput.select();
          if (floatInput.value.trim()) {
            syncDropdownResults(resultsEl, floatInput.value);
          }
        }
      },
      true
    );

    dock.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!floatInput.value.trim()) {
        floatInput.focus({ preventScroll: true });
        return;
      }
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

  function normalizeTopicUrl(href) {
    try {
      const u = new URL(href, window.location.origin);
      return u.origin + u.pathname.replace(/\/+$/, "");
    } catch {
      return href || "";
    }
  }

  function updateTopicNewBadges() {
    if (!currentEnabled || !document.body) return;
    if (!chrome || !chrome.storage || !chrome.storage.local) return;

    const sidebarItems = Array.from(document.querySelectorAll("aside li, .sidebar li"));
    if (!sidebarItems.length) return;

    chrome.storage.local.get({ [TOPIC_STORE_KEY]: {} }, (res) => {
      const store = res[TOPIC_STORE_KEY] || {};
      let changed = false;

      sidebarItems.forEach((li) => {
        const topicLink = li.querySelector(":scope > a[href]");
        if (!topicLink) return;
        const topicKey = normalizeTopicUrl(topicLink.href);
        if (!topicKey) return;

        // Collect nested article links inside this topic
        const childLinks = Array.from(li.querySelectorAll("ul a[href]"))
          .map((a) => normalizeTopicUrl(a.href))
          .filter((u) => u && u !== topicKey);

        if (childLinks.length > 0) {
          const entry = store[topicKey];
          if (!entry) {
            store[topicKey] = {
              known: Array.from(new Set(childLinks)),
              hasNew: false,
              updatedAt: Date.now()
            };
            changed = true;
          } else {
            const knownSet = new Set(entry.known || []);
            const newlyFound = childLinks.filter((u) => !knownSet.has(u));
            if (newlyFound.length > 0) {
              newlyFound.forEach((u) => knownSet.add(u));
              entry.known = Array.from(knownSet);
              entry.hasNew = true;
              entry.updatedAt = Date.now();
              changed = true;
            }
          }
        }

        // Clear NEW* badge when user clicks into the topic
        if (!topicLink.dataset.ugBadgeBound) {
          topicLink.dataset.ugBadgeBound = "true";
          topicLink.addEventListener("click", () => {
            if (store[topicKey] && store[topicKey].hasNew) {
              store[topicKey].hasNew = false;
              chrome.storage.local.set({ [TOPIC_STORE_KEY]: store });
              const badge = topicLink.querySelector(`.${NEW_BADGE_CLASS}`);
              if (badge) badge.remove();
            }
          });
        }

        // Render or remove the flashing NEW* badge
        const existingBadge = topicLink.querySelector(`.${NEW_BADGE_CLASS}`);
        const shouldShow = Boolean(store[topicKey] && store[topicKey].hasNew);
        if (shouldShow && !existingBadge) {
          const badge = document.createElement("span");
          badge.className = NEW_BADGE_CLASS;
          badge.textContent = "NEW*";
          topicLink.appendChild(badge);
        } else if (!shouldShow && existingBadge) {
          existingBadge.remove();
        }
      });

      if (changed) {
        chrome.storage.local.set({ [TOPIC_STORE_KEY]: store });
      }
    });
  }

  function scheduleTopicBadgeCheck() {
    if (topicBadgeTimer) clearTimeout(topicBadgeTimer);
    topicBadgeTimer = setTimeout(updateTopicNewBadges, 250);
  }

  function normalizeLightSurfaces() {
    if (!currentEnabled || !document.body) return;
    injectFloatingSearch();
    injectFloatingLangSwitcher();
    injectThemeToggleButton();
    injectScrollControls();
    scheduleTopicBadgeCheck();

    const candidates = document.querySelectorAll(
      "div, section, header, nav, aside, main, p, blockquote, td, th, tr, ul, ol, li, span, a, button"
    );

    candidates.forEach((el) => {
      if (!el || el.nodeType !== 1) return;
      if (el.id === SVG_ID || (el.closest && el.closest(`#${FLOATING_SEARCH_ID}`))) return;

      const style = window.getComputedStyle(el);
      if (!style) return;

      // Universally widen centered fixed-max-width layout containers
      if (
        el.hasAttribute &&
        !el.hasAttribute("data-ug-wide") &&
        (el.tagName === "DIV" || el.tagName === "MAIN" || el.tagName === "SECTION")
      ) {
        const mw = parseFloat(style.maxWidth);
        if (!Number.isNaN(mw) && mw >= 760 && mw <= 1320 && style.maxWidth && style.maxWidth.endsWith("px")) {
          el.setAttribute("data-ug-wide", "true");
        }
      }

      if (el.hasAttribute("data-ug-surface")) return;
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
      root.classList.toggle(LIGHT_CLASS, settings.themeMode === "light");
      root.setAttribute("data-ug-width", settings.widthMode || "original");
      injectLiquidGlassSvg();
      normalizeLightSurfaces();
      startObserver();
    } else {
      root.classList.remove(HTML_CLASS);
      root.classList.remove(LIGHT_CLASS);
      root.removeAttribute("data-ug-width");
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
