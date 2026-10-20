// Runs before upstream scripts. This bridge reports preview health, never authorization.
export function previewBridge(config) {
  const NativeURL = window.URL;
  const previewBase = config.previewBase;
  const previewUrl = new NativeURL(previewBase);
  const previewPath = previewUrl.pathname.replace(/\/$/, '');
  const resourcePrefix = '/__proofly__/resource/';
  let sequence = 0;
  let currentUrl = config.documentUrl;
  let navigating = false;
  const report = (type, detail = '', payload = {}) => {
    if (type === 'NAVIGATING') navigating = true;
    if (type === 'NAVIGATED' || type === 'LOADED') {
      const url = new NativeURL(detail);
      payload.pagePath = url.pathname + url.search + (/^#(?:\/|!)/.test(url.hash) ? url.hash : '');
    }
    parent.postMessage({
      protocol: 'proofly-preview-v1', sessionId: config.sessionId, nonce: config.nonce,
      seq: ++sequence, type, detail: String(detail).slice(0, 300), ...payload,
    }, config.appOrigin);
  };
  const sessionPath = (url) => url.origin === previewUrl.origin && url.pathname.startsWith(previewPath + '/')
    ? url.pathname.slice(previewPath.length) : null;
  const upstreamUrl = () => {
    const actual = new NativeURL(location.href);
    const path = sessionPath(actual);
    if (path !== null && !path.startsWith(resourcePrefix)) return new NativeURL(path + actual.search + actual.hash, config.upstreamOrigin).href;
    return currentUrl;
  };
  function rewrite(value) {
    const text = String(value);
    if (/^(?:data:|blob:|#)/i.test(text)) return text;
    const url = new NativeURL(text, upstreamUrl());
    if (sessionPath(url) !== null) return url.href;
    // Upgrade public HTTP asset references; the gateway itself only fetches HTTPS.
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.origin === config.upstreamOrigin) return previewBase + url.pathname + url.search + url.hash;
    const id = config.resources[url.origin];
    if (id) return previewBase + resourcePrefix + id + url.pathname + url.search + url.hash;
    throw new TypeError('Proofly: destination is outside this preview session');
  }
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    try {
      const method = (options.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
      if (!['GET', 'HEAD'].includes(method)) { report('BLOCKED', 'Preview only supports read-only requests (GET/HEAD).'); return Promise.reject(new TypeError('Read-only preview')); }
      const url = rewrite(input instanceof Request ? input.url : input);
      // Upstream credentials and client-supplied authorization are never needed.
      return originalFetch(url, { method, signal: options.signal, credentials: 'omit', redirect: 'follow' });
    } catch (error) { return Promise.reject(error); }
  };
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (!['GET', 'HEAD'].includes(String(method).toUpperCase())) { report('BLOCKED', 'Preview does not support form submissions or write requests.'); throw new TypeError('Read-only preview'); }
    return originalOpen.call(this, method, rewrite(url), ...rest);
  };
  const originalAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (['src', 'href', 'poster'].includes(String(name).toLowerCase()) && !['iframe', 'base'].includes(this.localName)) {
      try { value = rewrite(value); } catch { value = 'about:blank'; }
    }
    return originalAttribute.call(this, name, value);
  };
  for (const [constructor, property] of [[HTMLImageElement, 'src'], [HTMLScriptElement, 'src'], [HTMLLinkElement, 'href'], [HTMLSourceElement, 'src'], [HTMLMediaElement, 'src']]) {
    const descriptor = Object.getOwnPropertyDescriptor(constructor.prototype, property);
    if (descriptor?.set && descriptor.configurable) Object.defineProperty(constructor.prototype, property, {
      ...descriptor, set(value) { try { descriptor.set.call(this, rewrite(value)); } catch { descriptor.set.call(this, 'about:blank'); } },
    });
  }
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method].bind(history);
    history[method] = (data, unused, url) => {
      const result = original(data, unused, url == null ? url : rewrite(url));
      currentUrl = upstreamUrl(); report('NAVIGATED', currentUrl); return result;
    };
  }
  window.addEventListener('popstate', () => report('NAVIGATED', upstreamUrl()));
  let geometryFrame = 0;
  const reportGeometry = () => {
    geometryFrame = 0;
    const root = document.documentElement;
    if (!root) return;
    const scrollEl = document.scrollingElement || root || document.body;
    let scrollX = window.scrollX || scrollEl?.scrollLeft || 0;
    let scrollY = window.scrollY || scrollEl?.scrollTop || 0;
    if (scrollY === 0) {
      const container = document.querySelector('main, #root, #app, [data-scroll-container]');
      if (container && container.scrollTop > 0) {
        scrollY = container.scrollTop;
        scrollX = container.scrollLeft;
      }
    }
    report('GEOMETRY', '', { geometry: {
      x: scrollX, y: scrollY,
      width: Math.max(root.scrollWidth, root.clientWidth),
      height: Math.max(root.scrollHeight, root.clientHeight, document.body?.scrollHeight ?? 0),
      viewportWidth: root.clientWidth, viewportHeight: root.clientHeight,
    } });
  };
  const scheduleGeometry = () => { if (!geometryFrame) geometryFrame = requestAnimationFrame(reportGeometry); };
  window.addEventListener('scroll', scheduleGeometry, { passive: true });
  window.addEventListener('resize', scheduleGeometry);
  window.addEventListener('hashchange', () => { report('NAVIGATED', upstreamUrl()); scheduleGeometry(); });
  const setupObservers = () => {
    try {
      const observer = new ResizeObserver(scheduleGeometry);
      if (document.documentElement) observer.observe(document.documentElement);
      if (document.body) observer.observe(document.body);
    } catch {}
    scheduleGeometry();
  };
  setupObservers();
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', setupObservers, { once: true });
  }
  // Pointer events inside the isolated frame cannot bubble into the host canvas.
  document.addEventListener('pointerdown', (event) => {
    if (event.button === 0 && event.isPrimary) report('CANVAS_POINTER_DOWN');
  }, true);
  document.addEventListener('submit', (event) => { event.preventDefault(); event.stopImmediatePropagation(); report('BLOCKED', 'Forms, sign-in, and checkout are disabled in preview.'); }, true);
  document.addEventListener('click', (event) => {
    if (textEditEnabled) {
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (anchor) event.preventDefault();
      return;
    }
    const anchor = event.target instanceof Element ? event.target.closest('a') : null;
    if (!anchor) return;
    try {
      if (anchor.hasAttribute('data-proofly-blocked')) throw new Error('blocked');
      const url = new NativeURL(rewrite(anchor.getAttribute('href') ?? '#'), location.href);
      const path = sessionPath(url);
      if (path === null || path.startsWith(resourcePrefix)) throw new Error('blocked');
      anchor.removeAttribute('target'); anchor.removeAttribute('download');
      originalAttribute.call(anchor, 'href', url.href);
      if (url.pathname !== location.pathname || url.search !== location.search) queueMicrotask(() => {
        if (!event.defaultPrevented) report('NAVIGATING');
      });
    } catch { event.preventDefault(); event.stopImmediatePropagation(); report('BLOCKED', 'This link points outside the previewed website.'); }
  }, true);
  document.addEventListener('auxclick', (event) => {
    if (textEditEnabled) {
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (anchor) event.preventDefault();
    }
  }, true);
  try { navigator.sendBeacon = () => false; } catch { /* CSP also restricts outgoing traffic. */ }
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.reject(new TypeError('Service workers are unavailable in preview')); } catch { /* worker-src none also enforces this. */ }
  window.addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== parent || event.origin !== config.appOrigin || message?.protocol !== 'proofly-preview-v1'
      || message.sessionId !== config.sessionId || message.nonce !== config.nonce) return;
    if (message.type === 'PING') {
      report('ALIVE');
      if (reportedLoaded && !navigating) report('LOADED', upstreamUrl());
      scheduleGeometry();
    }
    if (message.type === 'SCROLL' && Number.isFinite(message.x) && Number.isFinite(message.y)) {
      const prevY = window.scrollY || document.documentElement?.scrollTop || document.body?.scrollTop || 0;
      const prevX = window.scrollX || document.documentElement?.scrollLeft || document.body?.scrollLeft || 0;
      window.scrollBy({ left: message.x, top: message.y, behavior: 'instant' });
      const curY = window.scrollY || document.documentElement?.scrollTop || document.body?.scrollTop || 0;
      if (curY === prevY && message.y !== 0) {
        if (document.documentElement) document.documentElement.scrollTop += message.y;
        if (document.body) document.body.scrollTop += message.y;
        const container = document.querySelector('main, #root, #app, [data-scroll-container], [class*="scroll"]');
        if (container) container.scrollTop += message.y;
      }
      if ((window.scrollX || document.documentElement?.scrollLeft || 0) === prevX && message.x !== 0) {
        if (document.documentElement) document.documentElement.scrollLeft += message.x;
        if (document.body) document.body.scrollLeft += message.x;
      }
      reportGeometry();
    }
    if (message.type === 'SCROLL_TO' && Number.isFinite(message.y)) {
      window.scrollTo({ top: message.y, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = message.y;
      if (document.body) document.body.scrollTop = message.y;
      const container = document.querySelector('main, #root, #app, [data-scroll-container], [class*="scroll"]');
      if (container) container.scrollTop = message.y;
      reportGeometry();
    }
    if (message.type === 'NAVIGATE' && typeof message.path === 'string' && message.path.startsWith('/') && !message.path.startsWith('//')) {
      const destination = new NativeURL(message.path, config.upstreamOrigin);
      if (destination.origin === config.upstreamOrigin && !destination.pathname.startsWith('/__proofly__/')) {
        report('NAVIGATING');
        location.href = rewrite(destination.href);
      }
    }
    if (message.type === 'SET_TEXT_EDIT_MODE') {
      setTextEditMode(Boolean(message.enabled));
    }
    if (message.type === 'HIGHLIGHT_TEXT_EDITS') {
      const nextScrollSeq = Number.isFinite(message.scrollSeq) ? message.scrollSeq : 0;
      const shouldScroll = nextScrollSeq !== highlightEditsState.scrollSeq;
      highlightEditsState = {
        enabled: Boolean(message.enabled),
        selectors: Array.isArray(message.selectors) ? message.selectors.filter(s => typeof s === 'string' && s.length <= 2000) : [],
        activeSelector: typeof message.activeSelector === 'string' ? message.activeSelector : null,
        scrollSeq: nextScrollSeq,
      };
      applyEditHighlights(shouldScroll);
    }
    if (message.type === 'SYNC_TEXT_EDITS' && Array.isArray(message.edits) && message.edits.length <= 500) {
      sharedTextEdits = message.edits.filter(edit => edit && typeof edit.id === 'string'
        && typeof edit.selector === 'string' && edit.selector.length <= 2000
        && typeof edit.before_text === 'string' && edit.before_text.length <= 10000
        && typeof edit.after_text === 'string' && edit.after_text.length <= 10000);
      applySharedTextEdits();
    }
    if (message.type === 'REVERT_TEXT_EDIT' && typeof message.selector === 'string') {
      const pending = pendingEdits.get(message.selector);
      if (pending) {
        pending.el.textContent = pending.before;
        pendingEdits.delete(message.selector);
      }
      applySharedTextEdits();
    }
  });

  let textEditEnabled = false;
  let activeEditingEl = null;
  let hoveredTextEl = null;
  let editingBaseline = null;
  let sharedTextEdits = [];
  const appliedTextEdits = new Map();
  const pendingEdits = new Map();
  let highlightEditsState = { enabled: false, selectors: [], activeSelector: null, scrollSeq: 0 };

  function ensureHighlightStyles() {
    if (document.getElementById('__proofly_diff_styles__')) return;
    const style = document.createElement('style');
    style.id = '__proofly_diff_styles__';
    style.textContent = `
      [data-proofly-diff-idx] {
        outline: 1.5px dashed #a1a1aa !important;
        outline-offset: 4px !important;
        border-radius: 4px !important;
        transition: outline 0.15s ease, background-color 0.15s ease !important;
      }
      [data-proofly-diff-active="true"] {
        outline: 2px solid #18181b !important;
        outline-offset: 5px !important;
        background-color: rgba(254, 240, 138, 0.45) !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function applyEditHighlights(shouldScroll = false) {
    for (const el of document.querySelectorAll('[data-proofly-diff-idx]')) {
      el.removeAttribute('data-proofly-diff-idx');
      el.removeAttribute('data-proofly-diff-active');
    }
    if (!highlightEditsState.enabled || !highlightEditsState.selectors.length) return;
    ensureHighlightStyles();
    highlightEditsState.selectors.forEach((selector, idx) => {
      let el;
      try { el = document.querySelector(selector); } catch { return; }
      if (!el) return;
      el.setAttribute('data-proofly-diff-idx', String(idx + 1));
      if (selector === highlightEditsState.activeSelector) {
        el.setAttribute('data-proofly-diff-active', 'true');
        if (shouldScroll) {
          const rect = el.getBoundingClientRect();
          const scrollTop = window.scrollY || document.documentElement?.scrollTop || document.body?.scrollTop || 0;
          const targetY = Math.max(0, scrollTop + rect.top - (window.innerHeight / 2) + (rect.height / 2));
          window.scrollTo({ top: targetY, behavior: 'smooth' });
          if (document.documentElement) document.documentElement.scrollTop = targetY;
          scheduleGeometry();
        }
      }
    });
  }

  function textSelector(el) {
    const parts = [];
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const siblings = [...(node.parentElement?.children || [])].filter(child => child.localName === node.localName);
      parts.unshift(node.localName + ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')');
    }
    return 'html > ' + parts.join(' > ');
  }

  function applySharedTextEdits() {
    const selectors = new Set(sharedTextEdits.map(edit => edit.selector));
    for (const [selector, previous] of appliedTextEdits) {
      if (!selectors.has(selector) && !pendingEdits.has(selector) && previous.el !== activeEditingEl) {
        if (previous.el.textContent === previous.after) previous.el.textContent = previous.before;
        appliedTextEdits.delete(selector);
      }
    }
    for (const edit of sharedTextEdits) {
      const pending = pendingEdits.get(edit.selector);
      if (pending) {
        if (edit.after_text === pending.after) {
          pendingEdits.delete(edit.selector);
        } else {
          // Keep the optimistic local edit; do not let stale server echo revert it.
          continue;
        }
      }
      let el;
      try { el = document.querySelector(edit.selector); } catch { continue; }
      if (!el || el === activeEditingEl || !findTextTarget(el)) continue;
      const previous = appliedTextEdits.get(edit.selector);
      // A selector alone cannot prove that a changed upstream element is the same target.
      if (el.textContent !== edit.before_text && !(previous?.el === el && el.textContent === previous.after)) continue;
      if (el.textContent !== edit.after_text) el.textContent = edit.after_text;
      appliedTextEdits.set(edit.selector, { el, before: edit.before_text, after: edit.after_text, id: edit.id });
      if (highlightEditsState.enabled) applyEditHighlights(false);
    }
    scheduleGeometry();
  }

  function findTextTarget(target) {
    if (!(target instanceof Element)) return null;
    if (target.closest('input, textarea, select, script, style')) return null;
    if (activeEditingEl && (target === activeEditingEl || activeEditingEl.contains(target))) {
      return activeEditingEl;
    }

    const textTag = target.closest('h1, h2, h3, h4, h5, h6, p, span, a, button, li, label, strong, em, b, i, blockquote, td, th');
    const candidate = textTag || target;
    if (candidate === document.body || candidate === document.documentElement) return null;

    if (!candidate.childElementCount && candidate.textContent && candidate.textContent.trim().length > 0 && candidate.textContent.length <= 10000) {
      return candidate;
    }

    if (candidate.childElementCount === 1) {
      const child = candidate.firstElementChild;
      if (child && !child.childElementCount && child.textContent && child.textContent.trim().length > 0 && child.textContent.length <= 10000) {
        return child;
      }
    }

    for (const node of candidate.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent && node.textContent.trim().length > 0 && candidate.textContent.length <= 10000) {
        return candidate;
      }
    }

    return null;
  }

  function finishEditing(el, cancel = false) {
    if (!el) return;
    const baseline = editingBaseline;
    const after = el.textContent || '';
    editingBaseline = null;

    if (cancel) {
      if (baseline) el.textContent = baseline.before;
      if (baseline) pendingEdits.delete(baseline.selector);
    } else {
      // Optimistic update: keep the edited text in the DOM immediately with 0ms delay!
      el.textContent = after;
      if (baseline) {
        pendingEdits.set(baseline.selector, { el, before: baseline.before, after, editId: baseline.editId });
        appliedTextEdits.set(baseline.selector, { el, before: baseline.before, after, id: baseline.editId });
      }
    }

    el.removeAttribute('contenteditable');
    el.style.removeProperty('outline');
    el.style.removeProperty('outline-offset');
    el.style.removeProperty('cursor');
    if (activeEditingEl === el) activeEditingEl = null;

    if (!cancel && baseline && baseline.before !== after) {
      if (after.length <= 10000) report('TEXT_EDIT_COMMITTED', '', { edit: { ...baseline, after } });
      else report('BLOCKED', 'Text edits must be under 10,000 characters.');
    }
    applySharedTextEdits();
    scheduleGeometry();
  }

  function setTextEditMode(enabled) {
    textEditEnabled = enabled;
    if (!enabled) {
      if (activeEditingEl) finishEditing(activeEditingEl);
      if (hoveredTextEl) {
        hoveredTextEl.style.removeProperty('outline');
        hoveredTextEl.style.removeProperty('outline-offset');
        hoveredTextEl.style.removeProperty('cursor');
        hoveredTextEl = null;
      }
    }
  }

  document.addEventListener('mouseover', (e) => {
    if (!textEditEnabled) return;
    const target = findTextTarget(e.target);
    if (target && target !== activeEditingEl) {
      if (hoveredTextEl && hoveredTextEl !== target && hoveredTextEl !== activeEditingEl) {
        hoveredTextEl.style.removeProperty('outline');
        hoveredTextEl.style.removeProperty('outline-offset');
        hoveredTextEl.style.removeProperty('cursor');
      }
      hoveredTextEl = target;
      target.style.outline = '2px dashed #087BFF';
      target.style.outlineOffset = '3px';
      target.style.cursor = 'text';
    }
  }, true);

  document.addEventListener('mouseout', (e) => {
    if (!textEditEnabled) return;
    if (hoveredTextEl && hoveredTextEl !== activeEditingEl) {
      hoveredTextEl.style.removeProperty('outline');
      hoveredTextEl.style.removeProperty('outline-offset');
      hoveredTextEl.style.removeProperty('cursor');
      hoveredTextEl = null;
    }
  }, true);

  document.addEventListener('click', (e) => {
    if (!textEditEnabled) return;
    const target = findTextTarget(e.target);
    if (target) {
      e.preventDefault();
      e.stopPropagation();
      if (activeEditingEl === target) return;
      if (activeEditingEl && activeEditingEl !== target) {
        finishEditing(activeEditingEl);
      }
      activeEditingEl = target;
      const selector = textSelector(target);
      editingBaseline = { selector, before: target.textContent || '', editId: appliedTextEdits.get(selector)?.id };
      target.setAttribute('contenteditable', 'plaintext-only');
      target.style.outline = '2px solid #087BFF';
      target.style.outlineOffset = '3px';
      target.focus();
    } else if (e.target instanceof Element && e.target.closest('a')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!textEditEnabled || !activeEditingEl) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      finishEditing(activeEditingEl, true);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      finishEditing(activeEditingEl, false);
      return;
    }
  }, true);

  document.addEventListener('focusout', (e) => {
    if (activeEditingEl && e.target === activeEditingEl) {
      finishEditing(activeEditingEl);
    }
  }, true);
  let textSyncTimer;
  const textObserver = new MutationObserver(() => {
    clearTimeout(textSyncTimer);
    textSyncTimer = setTimeout(applySharedTextEdits, 100);
  });
  textObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  let reportedLoaded = false;
  const markLoaded = () => {
    if (reportedLoaded) {
      reportGeometry();
      applySharedTextEdits();
      return;
    }
    reportedLoaded = true;
    report('LOADED', upstreamUrl());
    reportGeometry();
    applySharedTextEdits();
  };
  report('HELLO');
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    markLoaded();
  } else {
    requestAnimationFrame(() => {
      if (document.body) markLoaded();
    });
    document.addEventListener('DOMContentLoaded', markLoaded, { once: true });
  }
  window.addEventListener('load', markLoaded, { once: true });
  reportGeometry();
}
