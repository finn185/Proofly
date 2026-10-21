// Runs before upstream scripts. This bridge reports preview health, never authorization.
export function previewBridge(config) {
  // Shim document.cookie, localStorage, and sessionStorage when sandboxed without allow-same-origin
  // so client frameworks (e.g. Saleor / Next.js) never crash with SecurityError during hydration.
  try {
    void document.cookie;
  } catch {
    let memoryCookie = '';
    const cookieDescriptor = {
      configurable: true,
      enumerable: true,
      get() { return memoryCookie; },
      set(val) {
        const pair = String(val).split(';')[0].trim();
        if (!pair) return;
        const eqIdx = pair.indexOf('=');
        const key = eqIdx >= 0 ? pair.slice(0, eqIdx).trim() : pair;
        const existing = memoryCookie ? memoryCookie.split('; ').filter(c => !c.startsWith(key + '=')) : [];
        existing.push(pair);
        memoryCookie = existing.join('; ');
      },
    };
    try { Object.defineProperty(Document.prototype, 'cookie', cookieDescriptor); } catch {}
    try { Object.defineProperty(document, 'cookie', cookieDescriptor); } catch {}
  }
  for (const storageProp of ['localStorage', 'sessionStorage']) {
    try {
      void window[storageProp];
    } catch {
      const store = new Map();
      const memoryStorage = {
        get length() { return store.size; },
        clear() { store.clear(); },
        getItem(k) { return store.has(String(k)) ? store.get(String(k)) : null; },
        key(i) { return [...store.keys()][Number(i)] ?? null; },
        removeItem(k) { store.delete(String(k)); },
        setItem(k, v) { store.set(String(k), String(v)); },
      };
      try {
        Object.defineProperty(window, storageProp, {
          configurable: true,
          enumerable: true,
          get() { return memoryStorage; },
        });
      } catch {}
    }
  }
  const NativeURL = window.URL;
  const previewBase = config.previewBase;
  const previewUrl = new NativeURL(previewBase);
  const previewPath = previewUrl.pathname.replace(/\/$/, '');
  const resourcePrefix = '/__proofly__/resource/';
  const stripSessionPrefix = (pathname) => {
    let p = String(pathname || '/');
    while (/^\/__proofly__\/s\/[a-f0-9]{40}(?=\/|$)/i.test(p)) {
      p = p.replace(/^\/__proofly__\/s\/[a-f0-9]{40}(?=\/|$)/i, '') || '/';
    }
    return p.startsWith('/') ? p : '/' + p;
  };
  let sequence = 0;
  const createDocumentId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16)).join('-');
  let documentId = createDocumentId();
  let currentUrl = config.documentUrl;
  let navigating = false;
  let navigatingTo = '';
  const prefetchedHrefs = new Set();
  let browseEnabled = true;
  let textEditEnabled = false;
  let elementSelectEnabled = false;
  let shiftInteractiveHeld = false;
  const canNavigateNow = (event) => {
    const shiftOrAlt = Boolean(event?.shiftKey || event?.altKey || shiftInteractiveHeld);
    if (textEditEnabled) return false;
    if (elementSelectEnabled) return shiftOrAlt;
    return browseEnabled || shiftOrAlt;
  };
  const showNavProgress = () => {
    try {
      let bar = document.getElementById('__proofly_nav_bar__');
      if (!bar && (document.body || document.documentElement)) {
        bar = document.createElement('div');
        bar.id = '__proofly_nav_bar__';
        bar.setAttribute('data-proofly-ui', 'true');
        bar.style.cssText = 'position:fixed;top:0;left:0;height:3px;width:72%;background:linear-gradient(90deg,#087BFF,#38bdf8);z-index:2147483647;pointer-events:none;transition:width 1.8s cubic-bezier(0.1,0.8,0.2,1),opacity 0.2s ease;box-shadow:0 0 8px rgba(8,123,255,0.6);';
        (document.body || document.documentElement).appendChild(bar);
      }
      if (bar) {
        bar.style.opacity = '1';
        bar.style.width = '30%';
        requestAnimationFrame(() => { if (bar) bar.style.width = '82%'; });
      }
    } catch {}
  };
  const hideNavProgress = () => {
    try {
      const bar = document.getElementById('__proofly_nav_bar__');
      if (bar) {
        bar.style.width = '100%';
        bar.style.opacity = '0';
      }
    } catch {}
  };
  const report = (type, detail = '', payload = {}) => {
    if (type === 'NAVIGATING') {
      navigating = true;
      showNavProgress();
      if (detail) {
        try {
          const url = new NativeURL(detail, config.upstreamOrigin);
          const sp = sessionPath(url);
          const cleanPath = stripSessionPrefix(sp !== null ? sp : url.pathname);
          payload.pagePath = cleanPath + url.search + (/^#(?:\/|!)/.test(url.hash) ? url.hash : '');
        } catch {}
      }
    }
    if (type === 'NAVIGATED' || type === 'LOADED') {
      // Hydration/history updates from the outgoing document are not a
      // completed navigation. Only the new document may announce its URL.
      if (navigating) return;
      hideNavProgress();
      const url = new NativeURL(detail);
      const cleanPath = stripSessionPrefix(url.pathname);
      payload.pagePath = cleanPath + url.search + (/^#(?:\/|!)/.test(url.hash) ? url.hash : '');
    }
    parent.postMessage({
      protocol: 'proofly-preview-v1', sessionId: config.sessionId, nonce: config.nonce,
      documentId, seq: ++sequence, type, detail: String(detail).slice(0, 300), ...payload,
    }, '*');
  };
  const navigateToUrl = (targetHref) => {
    if (navigating && navigatingTo === targetHref) return;
    navigatingTo = targetHref;
    report('NAVIGATING', targetHref);
    location.href = targetHref;
  };
  const sessionPath = (url) => {
    const samePreviewOrigin = url.origin === previewUrl.origin || url.origin === location.origin;
    if (!samePreviewOrigin) return null;
    if (previewPath) {
      if (url.pathname === previewPath) return '/';
      if (url.pathname.startsWith(previewPath + '/')) return stripSessionPrefix(url.pathname.slice(previewPath.length) || '/');
    }
    return url.pathname.startsWith('/') ? stripSessionPrefix(url.pathname) : null;
  };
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
    const sp = sessionPath(url);
    if (sp !== null) {
      return previewBase + (sp.startsWith(resourcePrefix) ? sp : stripSessionPrefix(sp)) + url.search + url.hash;
    }
    // Upgrade public HTTP asset references; the gateway itself only fetches HTTPS.
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.origin === config.upstreamOrigin) {
      const cleanPath = stripSessionPrefix(url.pathname);
      return previewBase + cleanPath + url.search + url.hash;
    }
    const id = config.resources[url.origin];
    if (id) return previewBase + resourcePrefix + id + url.pathname + url.search + url.hash;
    throw new TypeError('Proofly: destination is outside this preview session');
  }
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    try {
      const method = (options.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
      if (!['GET', 'HEAD'].includes(method)) {
        return Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      const url = rewrite(input instanceof Request ? input.url : input);
      const parsedUrl = new NativeURL(url);
      const rawHeaders = options.headers ?? (input instanceof Request ? input.headers : undefined);
      const getHeader = (name) => {
        if (!rawHeaders) return null;
        if (typeof rawHeaders.get === 'function') return rawHeaders.get(name);
        if (Array.isArray(rawHeaders)) {
          const found = rawHeaders.find(([k]) => String(k).toLowerCase() === name.toLowerCase());
          return found ? String(found[1]) : null;
        }
        if (typeof rawHeaders === 'object') {
          for (const [k, v] of Object.entries(rawHeaders)) {
            if (k.toLowerCase() === name.toLowerCase()) return String(v);
          }
        }
        return null;
      };
      // Intercept Next.js App Router RSC requests so they never fall back to un-prefixed location.assign
      if (parsedUrl.searchParams.has('_rsc') || getHeader('rsc') === '1') {
        const isPrefetch = Boolean(
          getHeader('next-router-prefetch') ||
          getHeader('next-router-segment-prefetch') ||
          getHeader('x-nextjs-prefetch') ||
          getHeader('purpose') === 'prefetch' ||
          getHeader('sec-purpose') === 'prefetch'
        );
        if (isPrefetch) {
          parsedUrl.searchParams.delete('_rsc');
          return originalFetch(parsedUrl.href, {
            method: 'GET',
            signal: options.signal,
            credentials: 'omit',
          }).catch(() => {
            const fallback = new Response('', { headers: { 'content-type': 'text/html' } });
            Object.defineProperty(fallback, 'url', { value: parsedUrl.href });
            return fallback;
          });
        }
        if (canNavigateNow()) {
          parsedUrl.searchParams.delete('_rsc');
          if (parsedUrl.pathname !== location.pathname || parsedUrl.search !== location.search) {
            navigateToUrl(parsedUrl.href);
          }
        }
        return new Promise(() => {});
      }
      // Upstream credentials and client-supplied authorization are never needed.
      return originalFetch(url, { method, signal: options.signal, credentials: 'omit', redirect: 'follow' });
    } catch (error) { return Promise.reject(error); }
  };
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    const upper = String(method).toUpperCase();
    this.__prooflyReadOnlyBlocked = !['GET', 'HEAD'].includes(upper);
    if (this.__prooflyReadOnlyBlocked) {
      return originalOpen.call(this, 'GET', 'about:blank', ...rest);
    }
    return originalOpen.call(this, method, rewrite(url), ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__prooflyReadOnlyBlocked) return;
    return originalSend.call(this, ...args);
  };
  function rewriteSrcset(value) {
    return String(value).split(',').map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      const spaceIdx = trimmed.search(/\s/);
      const rawUrl = spaceIdx >= 0 ? trimmed.slice(0, spaceIdx) : trimmed;
      const descriptor = spaceIdx >= 0 ? trimmed.slice(spaceIdx) : '';
      try {
        return rewrite(rawUrl) + descriptor;
      } catch {
        return 'about:blank' + descriptor;
      }
    }).filter(Boolean).join(', ');
  }
  const originalAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    const attr = String(name).toLowerCase();
    if (['src', 'href', 'poster'].includes(attr) && !['iframe', 'base'].includes(this.localName)) {
      try { value = rewrite(value); } catch { value = 'about:blank'; }
    } else if (['srcset', 'imagesrcset'].includes(attr)) {
      value = rewriteSrcset(value);
    }
    return originalAttribute.call(this, name, value);
  };
  const originalGetAttribute = Element.prototype.getAttribute;
  Element.prototype.getAttribute = function (name) {
    const raw = originalGetAttribute.call(this, name);
    if (typeof raw === 'string' && ['src', 'href'].includes(String(name).toLowerCase())) {
      if (raw === previewBase) return '/';
      if (raw.startsWith(previewBase + '/') && !raw.startsWith(previewBase + resourcePrefix)) {
        return raw.slice(previewBase.length);
      }
    }
    return raw;
  };
  const rewriteSelector = (selector) => {
    if (typeof selector !== 'string' || (!selector.includes('src') && !selector.includes('href'))) return selector;
    return selector.replace(/(\[\s*(?:src|href)\s*(?:\^=|=)\s*)(['"]?)(\/(?!__proofly__\/)[^'"\]]*)\2(\s*\])/gi,
      (_, prefix, quote, path, suffix) => `${prefix}${quote}${previewBase}${path}${quote}${suffix}`);
  };
  for (const proto of [Document.prototype, Element.prototype, DocumentFragment.prototype]) {
    for (const method of ['querySelector', 'querySelectorAll']) {
      const orig = proto?.[method];
      if (typeof orig !== 'function') continue;
      proto[method] = function (selector) {
        return orig.call(this, rewriteSelector(selector));
      };
    }
  }
  for (const [constructor, property] of [
    [HTMLImageElement, 'src'],
    [HTMLScriptElement, 'src'],
    [HTMLLinkElement, 'href'],
    [HTMLAnchorElement, 'href'],
    [HTMLAreaElement, 'href'],
    [HTMLFormElement, 'action'],
    [HTMLSourceElement, 'src'],
    [HTMLMediaElement, 'src'],
  ]) {
    if (!constructor?.prototype) continue;
    const descriptor = Object.getOwnPropertyDescriptor(constructor.prototype, property);
    if (descriptor?.set && descriptor.configurable) Object.defineProperty(constructor.prototype, property, {
      ...descriptor, set(value) { try { descriptor.set.call(this, rewrite(value)); } catch { descriptor.set.call(this, 'about:blank'); } },
    });
  }
  try {
    window.open = (url) => {
      if (!browseEnabled || url == null) return null;
      try {
        const target = new NativeURL(rewrite(url), location.href);
        const path = sessionPath(target);
        if (path === null || path.startsWith(resourcePrefix)) throw new Error('blocked');
        navigateToUrl(target.href);
      } catch {
        report('BLOCKED', 'Popups and external links are disabled in preview.');
      }
      return null;
    };
  } catch {}
  for (const [constructor, property] of [[HTMLImageElement, 'srcset'], [HTMLSourceElement, 'srcset'], [HTMLLinkElement, 'imageSrcset']]) {
    const descriptor = Object.getOwnPropertyDescriptor(constructor?.prototype ?? {}, property);
    if (descriptor?.set && descriptor.configurable) Object.defineProperty(constructor.prototype, property, {
      ...descriptor, set(value) { descriptor.set.call(this, rewriteSrcset(value)); },
    });
  }
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method].bind(history);
    history[method] = (data, unused, url) => {
      const canNav = canNavigateNow();
      if (url != null) {
        try {
          const rewritten = rewrite(url);
          const targetUrl = new NativeURL(rewritten, location.href);
          const currentCleanPath = stripSessionPrefix(location.pathname);
          const targetCleanPath = stripSessionPrefix(targetUrl.pathname);
          const isSamePage = targetCleanPath === currentCleanPath && targetUrl.search === location.search;
          if (!canNav && targetCleanPath !== currentCleanPath) {
            return;
          }
          if (canNav && method === 'pushState' && !isSamePage) {
            navigateToUrl(targetUrl.href);
            return;
          }
          let result;
          try {
            result = original(data, unused, rewritten);
          } catch {
            try { result = original(data, unused); } catch {}
            if (canNav && !isSamePage) {
              navigateToUrl(targetUrl.href);
              return result;
            }
          }
          currentUrl = new NativeURL(targetCleanPath + targetUrl.search + targetUrl.hash, config.upstreamOrigin).href;
          report('NAVIGATED', currentUrl);
          return result;
        } catch {
          return;
        }
      }
      try {
        const result = original(data, unused);
        currentUrl = upstreamUrl();
        report('NAVIGATED', currentUrl);
        return result;
      } catch {
        return;
      }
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
    const targetEl = event.target instanceof Element ? event.target : null;
    const anchor = targetEl ? targetEl.closest('a') : null;
    if (!canNavigateNow(event)) {
      if (anchor) {
        event.preventDefault();
        if (!textEditEnabled && !elementSelectEnabled) {
          event.stopPropagation();
          event.stopImmediatePropagation();
        }
      }
      return;
    }
    // Non-anchor controls belong to the website router. Never guess a URL from
    // their visible label (which may be translated or edited during review).
    if (!anchor) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      return;
    }
    try {
      if (anchor.hasAttribute('data-proofly-blocked')) throw new Error('blocked');
      const attrHref = (originalGetAttribute.call(anchor, 'href') ?? anchor.getAttribute('href') ?? '').trim();
      const rawHref = attrHref || (anchor.href ? String(anchor.href).trim() : '');
      if (!rawHref || rawHref.startsWith('#')) return;
      if (/^javascript:/i.test(rawHref)) {
        event.preventDefault();
        return;
      }
      const url = new NativeURL(rewrite(rawHref), location.href);
      const path = sessionPath(url);
      if (path === null || path.startsWith(resourcePrefix)) throw new Error('blocked');
      anchor.removeAttribute('target'); anchor.removeAttribute('download');
      originalAttribute.call(anchor, 'href', url.href);
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (url.pathname !== location.pathname || url.search !== location.search) {
        navigateToUrl(url.href);
      } else if (url.hash !== location.hash) {
        location.hash = url.hash;
      }
    } catch {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      report('BLOCKED', 'This link points outside the previewed website.');
    }
  }, true);
  document.addEventListener('pointerover', (event) => {
    if (!canNavigateNow(event)) return;
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!anchor || anchor.hasAttribute('data-proofly-blocked')) return;
    try {
      const rawHref = (originalGetAttribute.call(anchor, 'href') ?? anchor.getAttribute('href') ?? '').trim();
      if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) return;
      const url = new NativeURL(rewrite(rawHref), location.href);
      const path = sessionPath(url);
      if (path === null || path.startsWith(resourcePrefix) || url.pathname === location.pathname) return;
      if (prefetchedHrefs.has(url.href)) return;
      prefetchedHrefs.add(url.href);
      void originalFetch(url.href, { method: 'GET', headers: { 'x-proofly-prefetch': '1' }, credentials: 'omit' }).catch(() => {});
    } catch {}
  }, { capture: true, passive: true });
  document.addEventListener('auxclick', (event) => {
    if (!canNavigateNow(event)) {
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (anchor) event.preventDefault();
    }
  }, true);
  try { navigator.sendBeacon = () => false; } catch { /* CSP also restricts outgoing traffic. */ }
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.reject(new TypeError('Service workers are unavailable in preview')); } catch { /* worker-src none also enforces this. */ }
  window.addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== parent || message?.protocol !== 'proofly-preview-v1'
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
        navigateToUrl(rewrite(destination.href));
      }
    }
    if (message.type === 'SET_BROWSE_MODE') {
      browseEnabled = Boolean(message.enabled);
    }
    if (message.type === 'SET_TEXT_EDIT_MODE') {
      setTextEditMode(Boolean(message.enabled));
    }
    if (message.type === 'SET_ELEMENT_SELECT_MODE') {
      setElementSelectMode(Boolean(message.enabled));
    }
    if (message.type === 'SELECT_ELEMENT_RELATIVE') {
      selectRelativeElement(message.direction === 'child' ? 'child' : 'parent');
    }
    if (message.type === 'FOCUS_ISSUE_ELEMENT') {
      setFocusedIssueElement(
        message.elementContext && typeof message.elementContext === 'object' ? message.elementContext : null,
        Number.isFinite(message.scrollSeq) ? message.scrollSeq : 0
      );
    }
    if (message.type === 'HIGHLIGHT_TEXT_EDITS') {
      const nextScrollSeq = Number.isFinite(message.scrollSeq) ? message.scrollSeq : 0;
      const shouldScroll = nextScrollSeq > 0 && nextScrollSeq !== highlightEditsState.scrollSeq;
      const rawEdits = Array.isArray(message.edits)
        ? message.edits
            .filter(
              (edit) =>
                edit &&
                typeof edit.selector === 'string' &&
                edit.selector.length <= 2000
            )
            .map((edit) => ({
              id: typeof edit.id === 'string' ? edit.id : '',
              selector: edit.selector,
              before_text: typeof edit.before_text === 'string' ? edit.before_text : '',
              after_text: typeof edit.after_text === 'string' ? edit.after_text : '',
            }))
        : [];
      const rawSelectors = Array.isArray(message.selectors)
        ? message.selectors.filter((s) => typeof s === 'string' && s.length <= 2000)
        : rawEdits.map((e) => e.selector);
      highlightEditsState = {
        enabled: Boolean(message.enabled),
        selectors: rawSelectors,
        edits: rawEdits,
        activeSelector: typeof message.activeSelector === 'string' ? message.activeSelector : null,
        activeEditId: typeof message.activeEditId === 'string' ? message.activeEditId : null,
        scrollSeq: nextScrollSeq,
      };
      if (shouldScroll) {
        pendingHighlightScroll = true;
      }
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

  let activeEditingEl = null;
  let hoveredTextEl = null;
  let editingBaseline = null;
  let sharedTextEdits = [];
  // Shared edits rewrite server-rendered text. Applying them before the page's own
  // framework has hydrated makes React reject the markup (error #418) and throw the
  // whole server render away, so they wait until the page has finished loading.
  let textEditsReleased = false;
  const appliedTextEdits = new Map();
  const pendingEdits = new Map();
  let highlightEditsState = {
    enabled: false,
    selectors: [],
    edits: [],
    activeSelector: null,
    activeEditId: null,
    scrollSeq: 0,
  };
  let pendingHighlightScroll = false;
  let highlightedDomEntries = [];

  function normalizeEditText(str) {
    return typeof str === 'string' ? str.replace(/\s+/g, ' ').trim() : '';
  }

  function resolveTextEditElement(selector, beforeText, afterText) {
    const normBefore = normalizeEditText(beforeText);
    const normAfter = normalizeEditText(afterText);
    const hasExpectedText = Boolean(normBefore || normAfter);
    const matchesExpectedText = (node) => {
      if (!(node instanceof Element) || isProoflyUiNode(node)) return false;
      if (!hasExpectedText) return true;
      const raw = node.textContent || '';
      if (raw === beforeText || raw === afterText) return true;
      const norm = normalizeEditText(raw);
      return Boolean((normBefore && norm === normBefore) || (normAfter && norm === normAfter));
    };

    if (typeof selector === 'string' && selector) {
      const applied = appliedTextEdits.get(selector);
      if (applied?.el && applied.el.isConnected && !isProoflyUiNode(applied.el)) {
        return applied.el;
      }

      // 1. Direct CSS selector match
      try {
        const direct = document.querySelector(selector);
        if (direct && !isProoflyUiNode(direct)) {
          if (!hasExpectedText || matchesExpectedText(direct)) {
            return direct;
          }
        }
      } catch {}

      // 2. Landmark-anchored selector fallback (handles body > div:nth-of-type(N) shifts from portals/overlays)
      const landmarkMatch = selector.match(
        /\b((?:main|header|footer|nav|article|section|aside|form)(?::nth-of-type\(\d+\))?(?:\s*>\s*.+)?)$/i
      );
      if (landmarkMatch && landmarkMatch[1] && landmarkMatch[1] !== selector) {
        try {
          const candidates = document.querySelectorAll(landmarkMatch[1]);
          for (const cand of candidates) {
            if (matchesExpectedText(cand)) return cand;
          }
          if (candidates.length === 1 && !isProoflyUiNode(candidates[0]) && findTextTarget(candidates[0])) {
            return candidates[0];
          }
        } catch {}
      }

      // 3. Relaxed body > div > ... descendant selector fallback
      if (selector.includes('body:nth-of-type(1) > div:nth-of-type(')) {
        const relaxed = selector.replace(/body:nth-of-type\(1\)\s*>\s*div:nth-of-type\(\d+\)\s*>\s*/i, 'body ');
        try {
          const candidates = document.querySelectorAll(relaxed);
          for (const cand of candidates) {
            if (matchesExpectedText(cand)) return cand;
          }
          if (candidates.length === 1 && !isProoflyUiNode(candidates[0]) && findTextTarget(candidates[0])) {
            return candidates[0];
          }
        } catch {}
      }
    }

    // 4. Leaf tag + exact text match fallback
    if (hasExpectedText) {
      let leafTag = '';
      if (typeof selector === 'string' && selector) {
        const parts = selector.split('>').map((s) => s.trim());
        const last = parts[parts.length - 1] || '';
        const m = last.match(/^([a-z0-9-]+)/i);
        if (m) leafTag = m[1].toLowerCase();
      }
      const defaultTags = 'h1,h2,h3,h4,h5,h6,p,span,a,button,li,label,strong,em,b,i,blockquote,td,th';
      const queries = leafTag && leafTag !== '*' ? [leafTag, defaultTags] : [defaultTags];
      for (const query of queries) {
        try {
          const nodes = document.querySelectorAll(query);
          let best = null;
          for (const node of nodes) {
            if (!matchesExpectedText(node)) continue;
            if (!best || node.childElementCount < best.childElementCount) {
              best = node;
              if (node.childElementCount === 0) break;
            }
          }
          if (best) return best;
        } catch {}
      }
    }

    return null;
  }

  function ensureHighlightStyles() {
    if (document.getElementById('__proofly_diff_styles__')) return;
    const style = document.createElement('style');
    style.id = '__proofly_diff_styles__';
    style.setAttribute('data-proofly-ui', 'true');
    style.textContent = `
      [data-proofly-diff-idx] {
        outline: 2px dashed #8b5cf6 !important;
        outline-offset: 4px !important;
        border-radius: 4px !important;
        background-color: rgba(139, 92, 246, 0.14) !important;
        transition: outline 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease !important;
      }
      [data-proofly-diff-active="true"] {
        outline: 2.5px solid #f59e0b !important;
        outline-offset: 5px !important;
        background-color: rgba(250, 204, 21, 0.34) !important;
        box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.28) !important;
      }
      @keyframes __proofly_diff_pulse__ {
        0%, 100% { box-shadow: 0 0 0 4px rgba(124, 58, 237, 0.26), 0 6px 20px rgba(124, 58, 237, 0.22); }
        50% { box-shadow: 0 0 0 7px rgba(245, 158, 11, 0.38), 0 8px 24px rgba(124, 58, 237, 0.32); }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureTextDiffOverlaysContainer() {
    let container = document.getElementById('__proofly_text_diff_overlays__');
    if (!container) {
      container = document.createElement('div');
      container.id = '__proofly_text_diff_overlays__';
      container.setAttribute('data-proofly-ui', 'true');
      container.style.cssText =
        'position:fixed;inset:0;pointer-events:none;z-index:2147483643;overflow:hidden;display:none;';
      document.documentElement.appendChild(container);
    }
    return container;
  }

  function renderTextDiffOverlays() {
    const container = ensureTextDiffOverlaysContainer();
    if (!highlightEditsState.enabled || !highlightedDomEntries.length) {
      container.style.display = 'none';
      container.textContent = '';
      return;
    }

    container.style.display = 'block';
    container.textContent = '';
    const vw = window.innerWidth || document.documentElement?.clientWidth || 1200;
    const vh = window.innerHeight || document.documentElement?.clientHeight || 800;

    for (const entry of highlightedDomEntries) {
      const { el, idx, isActive } = entry;
      if (!el || !el.isConnected) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (rect.bottom < -20 || rect.top > vh + 20 || rect.right < -20 || rect.left > vw + 20) continue;

      const box = document.createElement('div');
      box.setAttribute('data-proofly-ui', 'true');
      const pad = isActive ? 5 : 3;
      box.style.cssText = [
        'position:fixed',
        'pointer-events:none',
        'box-sizing:border-box',
        'border-radius:6px',
        `left:${Math.round(rect.left - pad)}px`,
        `top:${Math.round(rect.top - pad)}px`,
        `width:${Math.round(rect.width + pad * 2)}px`,
        `height:${Math.round(rect.height + pad * 2)}px`,
        isActive
          ? 'border:2.5px solid #7c3aed;background:rgba(250,204,21,0.22);animation:__proofly_diff_pulse__ 1.8s ease-in-out infinite;z-index:2;'
          : 'border:1.5px dashed #8b5cf6;background:rgba(139,92,246,0.08);z-index:1;',
      ].join(';');
      container.appendChild(box);

      const badge = document.createElement('div');
      badge.setAttribute('data-proofly-ui', 'true');
      badge.textContent = isActive ? `T${idx} · Highlighted` : `T${idx}`;
      const badgeTop = rect.top >= 28 ? rect.top - 24 : Math.min(vh - 24, rect.bottom + 6);
      const badgeLeft = Math.max(6, Math.min(vw - 150, rect.left - pad));
      badge.style.cssText = [
        'position:fixed',
        'pointer-events:none',
        'display:inline-flex',
        'align-items:center',
        'gap:4px',
        `left:${Math.round(badgeLeft)}px`,
        `top:${Math.round(badgeTop)}px`,
        isActive ? 'padding:3px 8px' : 'padding:2px 6px',
        'border-radius:999px',
        isActive
          ? 'font:700 11px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#7c3aed;color:#ffffff;box-shadow:0 3px 10px rgba(124,58,237,0.38);z-index:3;'
          : 'font:700 10px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#6d28d9;color:#ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.18);opacity:0.92;z-index:2;',
      ].join(';');
      container.appendChild(badge);
    }
  }

  function scrollElementIntoCenter(el) {
    if (!el || !el.isConnected) return;
    const rect = el.getBoundingClientRect();
    const { scrollY } = getScrollOffsets();
    const vh = window.innerHeight || document.documentElement?.clientHeight || 700;
    const targetY = Math.max(0, Math.round(scrollY + rect.top - vh / 2 + rect.height / 2));
    window.scrollTo({ top: targetY, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = targetY;
    if (document.body) document.body.scrollTop = targetY;
    const container = document.querySelector('main, #root, #app, [data-scroll-container], [class*="scroll"]');
    if (container && container.scrollHeight > container.clientHeight) {
      container.scrollTop = targetY;
    }
    reportGeometry();
  }

  function applyEditHighlights(shouldScroll = false) {
    for (const el of document.querySelectorAll('[data-proofly-diff-idx]')) {
      el.removeAttribute('data-proofly-diff-idx');
      el.removeAttribute('data-proofly-diff-active');
    }
    highlightedDomEntries = [];

    const items =
      highlightEditsState.edits && highlightEditsState.edits.length > 0
        ? highlightEditsState.edits
        : highlightEditsState.selectors.map((selector) => {
            const match = sharedTextEdits.find((e) => e.selector === selector);
            return {
              id: match?.id || '',
              selector,
              before_text: match?.before_text || '',
              after_text: match?.after_text || '',
            };
          });

    if (!highlightEditsState.enabled || !items.length) {
      renderTextDiffOverlays();
      return;
    }

    ensureHighlightStyles();
    let scrolledToActive = false;

    items.forEach((item, idx) => {
      const el = resolveTextEditElement(item.selector, item.before_text, item.after_text);
      if (!el) return;
      const isActive =
        Boolean(highlightEditsState.activeEditId && item.id === highlightEditsState.activeEditId) ||
        Boolean(highlightEditsState.activeSelector && item.selector === highlightEditsState.activeSelector);
      el.setAttribute('data-proofly-diff-idx', String(idx + 1));
      if (isActive) {
        el.setAttribute('data-proofly-diff-active', 'true');
        if (shouldScroll || pendingHighlightScroll) {
          scrollElementIntoCenter(el);
          scrolledToActive = true;
        }
      }
      highlightedDomEntries.push({ el, idx: idx + 1, isActive });
    });

    if (scrolledToActive) {
      pendingHighlightScroll = false;
    }
    renderTextDiffOverlays();
  }

  function textSelector(el) {
    const parts = [];
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const siblings = [...(node.parentElement?.children || [])].filter(
        (child) => child.localName === node.localName && !isProoflyUiNode(child)
      );
      parts.unshift(node.localName + ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')');
    }
    return 'html > ' + parts.join(' > ');
  }

  function applySharedTextEdits() {
    if (!textEditsReleased) {
      if (highlightEditsState.enabled) applyEditHighlights(pendingHighlightScroll);
      return;
    }
    const selectors = new Set(sharedTextEdits.map((edit) => edit.selector));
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
      const el = resolveTextEditElement(edit.selector, edit.before_text, edit.after_text);
      if (!el || el === activeEditingEl || !findTextTarget(el)) continue;
      const previous = appliedTextEdits.get(edit.selector);
      const normCurrent = normalizeEditText(el.textContent);
      const normBefore = normalizeEditText(edit.before_text);
      const normAfter = normalizeEditText(edit.after_text);
      if (
        normCurrent !== normBefore &&
        normCurrent !== normAfter &&
        !(previous?.el === el && normCurrent === normalizeEditText(previous.after))
      ) {
        continue;
      }
      if (el.textContent !== edit.after_text) el.textContent = edit.after_text;
      appliedTextEdits.set(edit.selector, { el, before: edit.before_text, after: edit.after_text, id: edit.id });
    }
    if (highlightEditsState.enabled) {
      applyEditHighlights(pendingHighlightScroll);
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
    if (candidate === document.body || candidate === document.documentElement || isGiantLayoutWrapper(candidate)) return null;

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
    if (hoveredTextEl === el) hoveredTextEl = null;
    if (activeEditingEl === el) activeEditingEl = null;
    try { el.blur(); } catch {}
    report('TEXT_EDIT_BLURRED');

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
    } else {
      if (activeEditingEl) {
        finishEditing(activeEditingEl);
      } else {
        report('TEXT_EDIT_BLURRED');
      }
      if (e.target instanceof Element && e.target.closest('a')) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!textEditEnabled || !activeEditingEl) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      finishEditing(activeEditingEl, true);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      finishEditing(activeEditingEl, false);
      return;
    }
  }, true);

  const SHORTCUT_KEYS = new Set([
    '1', '2', '3', 'h', 'v', 'c', 'e', 't', 'm', 'a', 'l', 'r', 'o', 'p', 'u',
    'f', '?', '/', '\\', '|', 'escape', 'delete', 'backspace',
  ]);

  document.addEventListener('keydown', (e) => {
    if (e.isComposing || activeEditingEl) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) {
      return;
    }
    const lower = (e.key || '').toLowerCase();
    const isCtrlCombo = (e.ctrlKey || e.metaKey) && !e.altKey && (lower === 'z' || lower === 'y' || e.key === '\\' || e.key === '|');
    const isSpace = e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey;
    const isToolKey = !e.ctrlKey && !e.metaKey && !e.altKey && SHORTCUT_KEYS.has(lower);
    if (isCtrlCombo || isSpace || isToolKey) {
      e.preventDefault();
      e.stopPropagation();
      report('KEY_EVENT', e.key, {
        eventType: 'keydown',
        key: e.key,
        code: e.code,
        shiftKey: Boolean(e.shiftKey),
        ctrlKey: Boolean(e.ctrlKey),
        metaKey: Boolean(e.metaKey),
        altKey: Boolean(e.altKey),
        repeat: Boolean(e.repeat),
      });
    }
  }, true);

  document.addEventListener('keyup', (e) => {
    if (activeEditingEl) return;
    if (e.code === 'Space') {
      report('KEY_EVENT', e.key, {
        eventType: 'keyup',
        key: e.key,
        code: e.code,
        shiftKey: Boolean(e.shiftKey),
        ctrlKey: Boolean(e.ctrlKey),
        metaKey: Boolean(e.metaKey),
        altKey: Boolean(e.altKey),
        repeat: false,
      });
    }
  }, true);

  document.addEventListener('focusout', (e) => {
    if (activeEditingEl && e.target === activeEditingEl) {
      finishEditing(activeEditingEl);
    }
  }, true);

  window.addEventListener('blur', () => {
    if (activeEditingEl) {
      finishEditing(activeEditingEl);
    }
  });

  // =========================================================================
  // Element Select & Dynamic UI Element Context Engine
  // =========================================================================
  let hoveredSelectableEl = null;
  let selectedDomEl = null;
  let childHistoryStack = [];
  let pendingSelectedPayload = null;
  let freezeDynamicMenu = false;
  let pinnedMenuTrigger = null;
  let focusedIssueState = { elementContext: null, scrollSeq: 0 };
  let overlayRaf = 0;

  function isProoflyUiNode(node) {
    return node instanceof Element && Boolean(node.closest('[data-proofly-ui="true"], #__proofly_diff_styles__'));
  }

  function getScrollOffsets() {
    const root = document.documentElement;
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
    return {
      scrollX,
      scrollY,
      docWidth: Math.max(root?.scrollWidth || 0, root?.clientWidth || 0, 1),
      docHeight: Math.max(root?.scrollHeight || 0, root?.clientHeight || 0, document.body?.scrollHeight || 0, 1),
    };
  }

  function cleanElementText(el, maxLen = 120) {
    if (!(el instanceof Element)) return '';
    if (el.localName === 'img') {
      return (el.getAttribute('alt') || el.getAttribute('aria-label') || '').trim().slice(0, maxLen);
    }
    if (el.localName === 'input' || el.localName === 'textarea' || el.localName === 'select') {
      return (el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.getAttribute('name') || '').trim().slice(0, maxLen);
    }
    const raw = (el instanceof HTMLElement ? el.innerText : el.textContent) || el.getAttribute('aria-label') || el.getAttribute('title') || '';
    return raw.replace(/\s+/g, ' ').replace(/[\u25B2\u25BC\u25B4\u25BE\u2303\u2304^›»]+$/g, '').trim().slice(0, maxLen);
  }

  function getInteractiveMenuTrigger(el) {
    if (!(el instanceof Element)) return null;
    return el.closest('button[aria-expanded], [data-radix-collection-item][aria-expanded], [aria-haspopup], summary, [role="tab"]');
  }

  function isClosedInteractiveTrigger(el) {
    const trig = getInteractiveMenuTrigger(el);
    if (!trig) return false;
    const ariaExpanded = trig.getAttribute('aria-expanded');
    const dataState = (trig.getAttribute('data-state') || '').toLowerCase();
    if (ariaExpanded === 'false' || dataState === 'closed') return true;
    if (trig.hasAttribute('aria-haspopup') && ariaExpanded !== 'true' && dataState !== 'open') return true;
    if (trig.localName === 'summary' && !trig.closest('details')?.hasAttribute('open')) return true;
    if (trig.getAttribute('role') === 'tab' && trig.getAttribute('aria-selected') === 'false') return true;
    return false;
  }

  function isGiantLayoutWrapper(el) {
    if (!(el instanceof Element)) return true;
    if (['html', 'body', 'head', 'script', 'style', 'noscript', 'main'].includes(el.localName)) return true;
    const rect = el.getBoundingClientRect();
    const vw = Math.max(window.innerWidth || 1, 1);
    const vh = Math.max(window.innerHeight || 1, 1);
    if (['div', 'section', 'article', 'header', 'footer', 'nav', 'ul', 'form'].includes(el.localName)) {
      if (rect.width > vw * 0.85 && rect.height > vh * 0.48) return true;
      if (rect.width > vw * 0.92 && el.childElementCount > 4) return true;
    }
    return false;
  }

  function findSelectableElement(rawTarget, allowContainers = false) {
    if (!(rawTarget instanceof Element) || isProoflyUiNode(rawTarget)) return null;
    if (['html', 'body', 'head', 'script', 'style', 'noscript'].includes(rawTarget.localName)) return null;

    let el = rawTarget;
    // If inside an SVG icon, prefer the wrapping button/link or the root <svg>
    if (el instanceof SVGElement) {
      const interactiveParent = el.closest('a, button, [role="button"], [role="menuitem"], [role="tab"], [role="option"], label, summary');
      el = interactiveParent || el.closest('svg') || el;
    }

    // Only merge an inline text wrapper (span, strong, b, em, i) into its interactive parent
    // if that parent is a compact button/nav-link/menuitem (NOT a large multi-element Product Card!).
    if (['span', 'strong', 'b', 'em', 'i', 'small', 'u', 'label'].includes(el.localName)) {
      const interactive = el.closest('a, button, [role="button"], [role="menuitem"], [role="tab"], [role="option"], summary');
      if (interactive && interactive !== document.body) {
        const iRect = interactive.getBoundingClientRect();
        const hasBlockMedia = Boolean(interactive.querySelector('img, picture, video, h1, h2, h3, h4, article'));
        if (!hasBlockMedia && iRect.width <= 340 && iRect.height <= 64) {
          el = interactive;
        }
      }
    }

    // Walk up if element has zero/tiny box
    while (el && el !== document.body && el !== document.documentElement) {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 4 && rect.height >= 4) break;
      el = el.parentElement;
    }

    if (!el || el === document.body || el === document.documentElement) return null;
    if (!allowContainers && isGiantLayoutWrapper(el)) return null;
    return el;
  }

  function cssEscapeIdent(val) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(val);
    return String(val).replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }

  function isStableId(id) {
    if (!id || typeof id !== 'string' || id.length > 64) return false;
    if (/^(:r|radix-|headlessui-|react-aria-|mui-|\d)/.test(id)) return false;
    if (/[a-f0-9]{12,}/i.test(id)) return false;
    return true;
  }

  function buildSmartSelector(el) {
    if (!(el instanceof Element)) return '';
    try {
      if (isStableId(el.id)) {
        const byId = '#' + cssEscapeIdent(el.id);
        if (document.querySelectorAll(byId).length === 1) return byId;
      }
      const testId = el.getAttribute('data-testid') || el.getAttribute('data-test') || el.getAttribute('data-cy');
      if (testId && testId.length <= 80) {
        const attrName = el.hasAttribute('data-testid') ? 'data-testid' : el.hasAttribute('data-test') ? 'data-test' : 'data-cy';
        const byTest = `${el.localName}[${attrName}="${ cssEscapeIdent(testId) }"]`;
        if (document.querySelectorAll(byTest).length === 1) return byTest;
      }
      if (el.localName === 'a' && el.getAttribute('href')) {
        const rawHref = el.getAttribute('href') || '';
        let cleanHref = rawHref;
        try {
          const u = new NativeURL(rawHref, location.href);
          const sp = sessionPath(u);
          cleanHref = sp !== null ? sp + u.search + u.hash : u.pathname + u.search + u.hash;
        } catch {}
        if (cleanHref && cleanHref !== '#' && cleanHref.length <= 120) {
          const byHref = `a[href$="${cleanHref.replace(/"/g, '\\"')}"]`;
          if (document.querySelectorAll(byHref).length === 1) return byHref;
        }
      }
    } catch {}
    return textSelector(el);
  }

  function detectDynamicContext(el) {
    let isDynamic = false;
    let dynamicParentLabel = undefined;
    let containerSelector = undefined;

    for (let node = el.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      const role = (node.getAttribute('role') || '').toLowerCase();
      const state = (node.getAttribute('data-state') || '').toLowerCase();
      const ariaModal = node.getAttribute('aria-modal') === 'true';
      const isDetails = node.localName === 'details' && node.hasAttribute('open');
      const isRadixContent = Boolean(node.hasAttribute('data-radix-navigation-menu-viewport') || node.hasAttribute('data-radix-popper-content-wrapper') || (node.id && node.id.includes('-content-')));
      let pos = 'static';
      try { pos = window.getComputedStyle(node).position; } catch {}

      const looksLikeFloatingOverlay =
        ['menu', 'menubar', 'listbox', 'dialog', 'alertdialog', 'tooltip', 'tree'].includes(role) ||
        state === 'open' ||
        ariaModal ||
        isDetails ||
        isRadixContent ||
        ((pos === 'absolute' || pos === 'fixed') && !['header', 'nav', 'footer'].includes(node.localName) && node.getBoundingClientRect().height < window.innerHeight * 0.92);

      if (looksLikeFloatingOverlay) {
        isDynamic = true;
        // 1. Check if an element controls this node via aria-controls or aria-owns
        if (node.id) {
          try {
            const controller = document.querySelector(`[aria-controls="${cssEscapeIdent(node.id)}"], [aria-owns="${cssEscapeIdent(node.id)}"]`);
            if (controller) {
              dynamicParentLabel = cleanElementText(controller, 48) || undefined;
              containerSelector = buildSmartSelector(controller);
              break;
            }
          } catch {}
        }
        // 2. Check globally inside header/nav for any currently expanded Radix/HeadlessUI trigger (e.g. "Accessories")
        const globalExpanded = document.querySelector('header button[aria-expanded="true"], nav button[aria-expanded="true"], header [data-state="open"]:is(button, a), nav [data-state="open"]:is(button, a), [aria-haspopup][aria-expanded="true"]');
        if (globalExpanded && !node.contains(globalExpanded)) {
          dynamicParentLabel = cleanElementText(globalExpanded, 48) || undefined;
          containerSelector = buildSmartSelector(globalExpanded);
          break;
        }
        // 3. Check if there is an active/expanded trigger inside the same nav/header/parent container
        const navScope = node.closest('li, [data-testid], nav, header') || node.parentElement;
        if (navScope) {
          const expandedTrigger = navScope.querySelector('[aria-expanded="true"], [data-state="open"], summary, button, a');
          if (expandedTrigger && !node.contains(expandedTrigger)) {
            dynamicParentLabel = cleanElementText(expandedTrigger, 48) || undefined;
            containerSelector = buildSmartSelector(expandedTrigger);
            break;
          }
          if (!containerSelector && navScope !== document.body) {
            containerSelector = buildSmartSelector(navScope);
          }
        }
        break;
      }
    }

    return { isDynamic, dynamicParentLabel, containerSelector };
  }

  function buildElementBreadcrumb(el, dynamicParentLabel) {
    const chain = [];
    let current = el;
    while (current && current !== document.body && current !== document.documentElement && chain.length < 5) {
      const tag = current.localName;
      const isTarget = current === el;
      const isLandmark = ['header', 'nav', 'main', 'footer', 'aside', 'section', 'article', 'form', 'dialog', 'ul', 'ol', 'table'].includes(tag);
      const isInteractive = ['a', 'button', 'input', 'select', 'textarea', 'summary', 'h1', 'h2', 'h3', 'h4'].includes(tag);
      const id = isStableId(current.id) ? `#${current.id}` : '';
      const role = current.getAttribute('role');

      if (isTarget || isLandmark || isInteractive || id || role) {
        let part = tag + id;
        if (isTarget) {
          const txt = cleanElementText(current, 36);
          if (txt) part += ` ("${txt}")`;
        } else if (['li', 'div', 'section', 'nav'].includes(tag)) {
          const aria = current.getAttribute('aria-label');
          if (aria && aria.length <= 32) part += ` ("${aria}")`;
        }
        chain.unshift(part);
      }
      current = current.parentElement;
    }
    if (dynamicParentLabel && !chain.some((item) => item.toLowerCase().includes(dynamicParentLabel.toLowerCase()))) {
      const insertIdx = Math.max(0, chain.length - 1);
      chain.splice(insertIdx, 0, `menu ("${dynamicParentLabel}")`);
    }
    return chain.join(' > ');
  }

  function sanitizeHtmlSnippet(el) {
    try {
      const clone = el.cloneNode(true);
      if (clone instanceof Element) {
        clone.removeAttribute('data-proofly-diff-idx');
        clone.removeAttribute('data-proofly-diff-active');
        clone.removeAttribute('data-proofly-blocked');
        clone.removeAttribute('contenteditable');
        for (const svg of clone.querySelectorAll('svg')) {
          svg.innerHTML = '...';
        }
        const raw = clone.outerHTML.replace(/\s+/g, ' ').trim();
        return raw.length > 380 ? raw.slice(0, 377) + '...' : raw;
      }
    } catch {}
    return '';
  }

  function formatElementLabel(el, text) {
    const tag = el.localName;
    const short = text ? (text.length > 34 ? text.slice(0, 34) + '…' : text) : '';
    if (tag === 'a') return short ? `Link "${short}"` : 'Link <a>';
    if (tag === 'button' || el.getAttribute('role') === 'button') return short ? `Button "${short}"` : 'Button';
    if (tag === 'img') return short ? `Image "${short}"` : 'Image <img>';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return short ? `Input "${short}"` : `Input <${tag}>`;
    if (/^h[1-6]$/.test(tag)) return short ? `Heading (${tag}) "${short}"` : `Heading <${tag}>`;
    return short ? `<${tag}> "${short}"` : `<${tag}>`;
  }

  function extractElementContext(el) {
    if (!(el instanceof Element)) return null;
    const rect = el.getBoundingClientRect();
    const text = cleanElementText(el, 240);
    const label = formatElementLabel(el, text);
    const selector = buildSmartSelector(el);
    const { isDynamic, dynamicParentLabel, containerSelector } = detectDynamicContext(el);
    const breadcrumb = buildElementBreadcrumb(el, dynamicParentLabel);
    const htmlSnippet = sanitizeHtmlSnippet(el);

    let rawHref = el.getAttribute('href') || undefined;
    if (rawHref) {
      try {
        const u = new NativeURL(rawHref, location.href);
        const sp = sessionPath(u);
        rawHref = sp !== null ? sp + u.search + u.hash : rawHref;
      } catch {}
    }

    const attributes = {};
    if (isStableId(el.id)) attributes.id = el.id;
    if (typeof el.className === 'string' && el.className.trim()) {
      attributes.className = el.className.trim().slice(0, 160);
    }
    if (rawHref) attributes.href = rawHref.slice(0, 200);
    if (el.getAttribute('src')) attributes.src = (el.getAttribute('src') || '').slice(0, 200);
    if (el.getAttribute('alt')) attributes.alt = (el.getAttribute('alt') || '').slice(0, 120);
    if (el.getAttribute('role')) attributes.role = (el.getAttribute('role') || '').slice(0, 60);
    if (el.getAttribute('aria-label')) attributes.ariaLabel = (el.getAttribute('aria-label') || '').slice(0, 120);
    const dataTestId = el.getAttribute('data-testid') || el.getAttribute('data-test') || el.getAttribute('data-cy');
    if (dataTestId) attributes.dataTestId = dataTestId.slice(0, 80);

    const computedStyles = {
      dimensions: `${Math.round(rect.width)}×${Math.round(rect.height)}px`,
    };
    try {
      const cs = window.getComputedStyle(el);
      if (cs.fontSize) computedStyles.fontSize = cs.fontSize;
      if (cs.fontWeight) computedStyles.fontWeight = cs.fontWeight;
      if (cs.color) computedStyles.color = cs.color;
      if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') computedStyles.backgroundColor = cs.backgroundColor;
      if (cs.padding && cs.padding !== '0px') computedStyles.padding = cs.padding;
      if (cs.borderRadius && cs.borderRadius !== '0px') computedStyles.borderRadius = cs.borderRadius;
    } catch {}

    const { scrollX, scrollY, docWidth, docHeight } = getScrollOffsets();
    const docX = scrollX + rect.left;
    const docY = scrollY + rect.top;
    const areaX = Math.max(0, Math.min(99, (docX / docWidth) * 100));
    const areaY = Math.max(0, Math.min(99.5, (docY / docHeight) * 100));
    const areaW = Math.max(1, Math.min(100 - areaX, (rect.width / docWidth) * 100));
    const areaH = Math.max(0.4, Math.min(100 - areaY, (rect.height / docHeight) * 100));

    return {
      elementContext: {
        selector,
        ...(containerSelector ? { containerSelector } : {}),
        tagName: el.localName,
        label,
        ...(text ? { text } : {}),
        breadcrumb,
        ...(htmlSnippet ? { htmlSnippet } : {}),
        ...(Object.keys(attributes).length ? { attributes } : {}),
        computedStyles,
        ...(isDynamic ? { isDynamic: true } : {}),
        ...(dynamicParentLabel ? { dynamicParentLabel } : {}),
      },
      anchor: {
        x: Math.max(2, Math.min(96, areaX + areaW)),
        y: Math.max(0.5, Math.min(99, areaY)),
        documentHeight: docHeight,
      },
      area: {
        x: areaX,
        y: areaY,
        w: areaW,
        h: areaH,
        kind: 'rectangle',
        color: '#087BFF',
      },
    };
  }

  function ensureInspectorOverlay() {
    let box = document.getElementById('__proofly_element_inspector__');
    if (!box) {
      box = document.createElement('div');
      box.id = '__proofly_element_inspector__';
      box.setAttribute('data-proofly-ui', 'true');
      box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;display:none;box-sizing:border-box;border-radius:6px;';
      const badge = document.createElement('div');
      badge.id = '__proofly_element_inspector_badge__';
      badge.setAttribute('data-proofly-ui', 'true');
      badge.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;display:none;align-items:center;gap:5px;padding:3px 7px;border-radius:5px;font:600 11px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#fff;background:#087BFF;box-shadow:0 3px 10px rgba(8,123,255,0.28),0 1px 2px rgba(0,0,0,0.16);white-space:nowrap;max-width:280px;overflow:hidden;text-overflow:ellipsis;';
      document.documentElement.appendChild(box);
      document.documentElement.appendChild(badge);
    }
    return {
      box,
      badge: document.getElementById('__proofly_element_inspector_badge__'),
    };
  }

  function ensureFocusedIssueOverlay() {
    let box = document.getElementById('__proofly_focused_element__');
    if (!box) {
      box = document.createElement('div');
      box.id = '__proofly_focused_element__';
      box.setAttribute('data-proofly-ui', 'true');
      box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483644;display:none;box-sizing:border-box;border-radius:6px;';
      const badge = document.createElement('div');
      badge.id = '__proofly_focused_element_badge__';
      badge.setAttribute('data-proofly-ui', 'true');
      badge.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483645;display:none;align-items:center;gap:5px;padding:3px 7px;border-radius:5px;font:600 11px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#fff;background:#087BFF;box-shadow:0 3px 10px rgba(0,0,0,0.2);white-space:nowrap;max-width:320px;overflow:hidden;text-overflow:ellipsis;';
      document.documentElement.appendChild(box);
      document.documentElement.appendChild(badge);
    }
    return {
      box,
      badge: document.getElementById('__proofly_focused_element_badge__'),
    };
  }

  function renderInspectorOverlay() {
    const { box, badge } = ensureInspectorOverlay();
    const focusedEl = focusedIssueState.elementContext ? findElementFromContext(focusedIssueState.elementContext).el : null;
    if (!elementSelectEnabled || !hoveredSelectableEl || !hoveredSelectableEl.isConnected || hoveredSelectableEl === focusedEl) {
      box.style.display = 'none';
      if (badge) badge.style.display = 'none';
      return;
    }
    const rect = hoveredSelectableEl.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      box.style.display = 'none';
      if (badge) badge.style.display = 'none';
      return;
    }

    const isClosedTrigger = isClosedInteractiveTrigger(hoveredSelectableEl);
    const isTrigger = isClosedTrigger || shiftInteractiveHeld;
    box.style.display = 'block';
    box.style.left = `${Math.round(rect.left - 2)}px`;
    box.style.top = `${Math.round(rect.top - 2)}px`;
    box.style.width = `${Math.round(rect.width + 4)}px`;
    box.style.height = `${Math.round(rect.height + 4)}px`;
    box.style.border = isTrigger ? '2px dashed #f59e0b' : '2px solid #087BFF';
    box.style.backgroundColor = isTrigger ? 'rgba(245, 158, 11, 0.08)' : 'rgba(8, 123, 255, 0.08)';

    if (badge) {
      const txt = cleanElementText(hoveredSelectableEl, 24);
      const { dynamicParentLabel } = detectDynamicContext(hoveredSelectableEl);
      const tag = hoveredSelectableEl.localName;
      const parentInfo = dynamicParentLabel ? ` · in ${dynamicParentLabel}` : '';
      const actionHint = isClosedTrigger ? ' · Click to open menu' : '';
      badge.textContent = `<${tag}>${txt ? ` "${txt}"` : ''}${parentInfo}${actionHint}`;
      badge.style.background = isTrigger ? '#d97706' : '#087BFF';
      badge.style.display = 'inline-flex';

      const inTopNav = Boolean(hoveredSelectableEl.closest('header, nav')) && rect.top < 72;
      let badgeTop = rect.top >= 28 ? rect.top - 25 : rect.bottom + 6;
      let badgeLeft = Math.max(8, Math.min(window.innerWidth - 260, rect.left));
      // Never place the badge directly below a top-nav item where dropdown menus open!
      if (inTopNav && rect.top < 28) {
        badgeTop = Math.max(4, rect.top);
        badgeLeft = Math.min(window.innerWidth - 240, rect.right + 8);
      }
      badge.style.top = `${Math.round(badgeTop)}px`;
      badge.style.left = `${Math.round(badgeLeft)}px`;
    }
  }

  function findElementFromContext(ctx) {
    if (!ctx || typeof ctx !== 'object') return { el: null, isFallbackContainer: false };
    let candidate = null;
    if (typeof ctx.selector === 'string' && ctx.selector) {
      try { candidate = document.querySelector(ctx.selector); } catch {}
    }
    const isElementVisible = (node) => {
      if (!(node instanceof Element) || !node.isConnected) return false;
      const r = node.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      try {
        const cs = window.getComputedStyle(node);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
      } catch {}
      return true;
    };

    if (isElementVisible(candidate)) {
      return { el: candidate, isFallbackContainer: false };
    }

    // Fallback search by tagName + href or exact textContent (handles dynamic React re-renders)
    if (typeof ctx.tagName === 'string' && ctx.tagName) {
      try {
        const nodes = document.querySelectorAll(ctx.tagName);
        for (const node of nodes) {
          if (!isElementVisible(node)) continue;
          if (ctx.attributes?.href) {
            const nodeHref = node.getAttribute('href') || '';
            if (nodeHref && (nodeHref === ctx.attributes.href || nodeHref.endsWith(ctx.attributes.href))) {
              if (!ctx.text || cleanElementText(node, 120).toLowerCase() === ctx.text.slice(0, 120).toLowerCase()) {
                return { el: node, isFallbackContainer: false };
              }
            }
          }
          if (ctx.text && cleanElementText(node, 120).toLowerCase() === ctx.text.slice(0, 120).toLowerCase()) {
            return { el: node, isFallbackContainer: false };
          }
        }
      } catch {}
    }

    // Target is hidden or unmounted (e.g. inside a closed dropdown like "Accessories" -> "Gift cards")!
    // Locate the nearest visible parent container or trigger button so the developer knows where to open it.
    if (typeof ctx.containerSelector === 'string' && ctx.containerSelector) {
      try {
        const container = document.querySelector(ctx.containerSelector);
        if (isElementVisible(container)) {
          return { el: container, isFallbackContainer: true };
        }
      } catch {}
    }
    if (typeof ctx.dynamicParentLabel === 'string' && ctx.dynamicParentLabel) {
      const targetLabel = ctx.dynamicParentLabel.toLowerCase();
      const triggers = document.querySelectorAll('header a, header button, nav a, nav button, [aria-haspopup], [aria-expanded], summary');
      for (const trig of triggers) {
        if (isElementVisible(trig) && cleanElementText(trig, 60).toLowerCase() === targetLabel) {
          return { el: trig, isFallbackContainer: true };
        }
      }
    }
    if (candidate && candidate.parentElement) {
      for (let anc = candidate.parentElement; anc && anc !== document.body; anc = anc.parentElement) {
        if (isElementVisible(anc)) {
          return { el: anc, isFallbackContainer: true };
        }
      }
    }

    return { el: null, isFallbackContainer: false };
  }

  function renderFocusedIssueOverlay(shouldScroll = false) {
    const { box, badge } = ensureFocusedIssueOverlay();
    const ctx = focusedIssueState.elementContext;
    if (!ctx) {
      box.style.display = 'none';
      if (badge) badge.style.display = 'none';
      return;
    }

    const { el, isFallbackContainer } = findElementFromContext(ctx);
    if (!el) {
      box.style.display = 'none';
      if (badge) badge.style.display = 'none';
      return;
    }

    if (shouldScroll) {
      const rect = el.getBoundingClientRect();
      if (rect.top < 48 || rect.bottom > window.innerHeight - 64) {
        scrollElementIntoCenter(el);
      }
    }

    const rect = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = `${Math.round(rect.left - 3)}px`;
    box.style.top = `${Math.round(rect.top - 3)}px`;
    box.style.width = `${Math.round(rect.width + 6)}px`;
    box.style.height = `${Math.round(rect.height + 6)}px`;
    box.style.border = isFallbackContainer ? '2px dashed #d97706' : '2px solid #087BFF';
    box.style.backgroundColor = isFallbackContainer ? 'rgba(245, 158, 11, 0.10)' : 'rgba(8, 123, 255, 0.08)';

    if (badge) {
      badge.style.display = 'inline-flex';
      badge.style.background = isFallbackContainer ? '#d97706' : '#087BFF';
      badge.textContent = isFallbackContainer
        ? `🎯 Inside "${ctx.dynamicParentLabel || 'menu'}": ${ctx.label || `<${ctx.tagName}>`}`
        : `🎯 ${ctx.label || `<${ctx.tagName}>`}`;
      const badgeTop = rect.top >= 28 ? rect.top - 25 : Math.min(window.innerHeight - 26, rect.bottom + 6);
      const badgeLeft = Math.max(8, Math.min(window.innerWidth - 300, rect.left));
      badge.style.top = `${Math.round(badgeTop)}px`;
      badge.style.left = `${Math.round(badgeLeft)}px`;
    }
  }

  function scheduleElementOverlays() {
    if (overlayRaf) return;
    overlayRaf = requestAnimationFrame(() => {
      overlayRaf = 0;
      if (elementSelectEnabled) renderInspectorOverlay();
      if (focusedIssueState.elementContext) renderFocusedIssueOverlay(false);
      if (highlightEditsState.enabled) renderTextDiffOverlays();
    });
  }

  window.addEventListener('scroll', scheduleElementOverlays, { passive: true, capture: true });
  window.addEventListener('resize', scheduleElementOverlays);

  function setElementSelectMode(enabled) {
    elementSelectEnabled = enabled;
    if (!enabled) {
      hoveredSelectableEl = null;
      selectedDomEl = null;
      childHistoryStack = [];
      pendingSelectedPayload = null;
      freezeDynamicMenu = false;
      pinnedMenuTrigger = null;
      if (document.documentElement) document.documentElement.style.removeProperty('cursor');
    } else {
      if (document.documentElement) document.documentElement.style.cursor = 'crosshair';
    }
    renderInspectorOverlay();
  }

  function setFocusedIssueElement(elementContext, scrollSeq) {
    const shouldScroll = Boolean(elementContext) && scrollSeq !== focusedIssueState.scrollSeq;
    focusedIssueState = { elementContext, scrollSeq };
    if (!elementContext) {
      selectedDomEl = null;
      childHistoryStack = [];
    }
    if (!elementContext || !elementContext.isDynamic) {
      freezeDynamicMenu = false;
    }
    renderFocusedIssueOverlay(shouldScroll);
  }

  function selectRelativeElement(direction) {
    const baseEl = (selectedDomEl && selectedDomEl.isConnected)
      ? selectedDomEl
      : (focusedIssueState.elementContext ? findElementFromContext(focusedIssueState.elementContext).el : null);
    if (!baseEl) return;

    let nextEl = null;
    if (direction === 'parent') {
      let p = baseEl.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        const r = p.getBoundingClientRect();
        if (r.width >= 8 && r.height >= 8) {
          nextEl = p;
          break;
        }
        p = p.parentElement;
      }
      if (nextEl) {
        childHistoryStack.push(baseEl);
      }
    } else if (direction === 'child') {
      while (childHistoryStack.length > 0) {
        const popped = childHistoryStack.pop();
        if (popped && popped.isConnected && baseEl.contains(popped) && popped !== baseEl) {
          nextEl = popped;
          break;
        }
      }
      if (!nextEl) {
        for (const child of baseEl.children) {
          if (isProoflyUiNode(child)) continue;
          const r = child.getBoundingClientRect();
          if (r.width >= 4 && r.height >= 4) {
            nextEl = child;
            break;
          }
        }
      }
    }

    if (nextEl) {
      const payload = extractElementContext(nextEl);
      if (payload) {
        selectedDomEl = nextEl;
        hoveredSelectableEl = nextEl;
        focusedIssueState = { elementContext: payload.elementContext, scrollSeq: focusedIssueState.scrollSeq };
        renderInspectorOverlay();
        renderFocusedIssueOverlay(false);
        report('ELEMENT_SELECTED', payload.elementContext.label, payload);
      }
    }
  }

  // Keep dynamic dropdowns/menus (e.g. Radix NavigationMenu "Accessories" -> "Gift cards") open
  // ONLY when the cursor leaves the iframe window (e.relatedTarget === null) to type in Proofly's CommentComposer!
  for (const leaveEvt of ['pointerleave', 'mouseleave', 'pointerout', 'mouseout', 'focusout', 'blur']) {
    document.addEventListener(leaveEvt, (e) => {
      if (!freezeDynamicMenu) return;
      if (e.relatedTarget !== null) return;
      e.stopPropagation();
      e.stopImmediatePropagation();
    }, true);
  }

  document.addEventListener('mousemove', (e) => {
    if (!elementSelectEnabled) return;
    shiftInteractiveHeld = Boolean(e.shiftKey || e.altKey);
    const target = findSelectableElement(e.target);
    if (target !== hoveredSelectableEl) {
      hoveredSelectableEl = target;
      renderInspectorOverlay();
    } else {
      scheduleElementOverlays();
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!elementSelectEnabled) return;
    if (e.key === 'Shift' || e.key === 'Alt') {
      shiftInteractiveHeld = true;
      renderInspectorOverlay();
    }
  }, true);

  document.addEventListener('keyup', (e) => {
    if (!elementSelectEnabled) return;
    if (e.key === 'Shift' || e.key === 'Alt') {
      shiftInteractiveHeld = false;
      renderInspectorOverlay();
    }
  }, true);

  document.addEventListener('pointerdown', (e) => {
    if (!elementSelectEnabled || e.button !== 0) return;
    const target = findSelectableElement(e.target, true);
    const menuTrigger = target ? getInteractiveMenuTrigger(target) : null;

    if (e.shiftKey || e.altKey) {
      pendingSelectedPayload = null;
      freezeDynamicMenu = false;
      return;
    }

    // If a menu trigger is still closed when clicked (click-only dropdown/accordion),
    // let the 1st click open it; once open (or for hover menus already open), clicking selects it!
    if (menuTrigger && isClosedInteractiveTrigger(menuTrigger) && pinnedMenuTrigger !== menuTrigger) {
      pinnedMenuTrigger = menuTrigger;
      pendingSelectedPayload = null;
      const hasInnerRoleLink = e.target instanceof Element && Boolean(e.target.closest('[role="link"]'));
      if (hasInnerRoleLink) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        try {
          menuTrigger.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true, pointerType: 'mouse' }));
          menuTrigger.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
          menuTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        } catch {}
      }
      renderInspectorOverlay();
      return;
    }

    if (target) {
      pinnedMenuTrigger = null;
      // Capture full element context & bounding box immediately on pointerdown BEFORE any dropdown/popover closes!
      selectedDomEl = target;
      childHistoryStack = [];
      pendingSelectedPayload = extractElementContext(target);
      freezeDynamicMenu = Boolean(pendingSelectedPayload?.elementContext?.isDynamic);
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener('mousedown', (e) => {
    if (!elementSelectEnabled || e.button !== 0 || e.shiftKey || e.altKey) return;
    if (pendingSelectedPayload) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener('click', (e) => {
    if (!elementSelectEnabled) return;
    const target = findSelectableElement(e.target, true);
    if (e.shiftKey || e.altKey || !pendingSelectedPayload) {
      // Interactive passthrough or menu open: prevent page navigation while letting dropdowns open!
      const anchor = e.target instanceof Element ? e.target.closest('a, [role="link"]') : null;
      if (anchor) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
      setTimeout(() => {
        scheduleGeometry();
        scheduleElementOverlays();
      }, 60);
      return;
    }
    const payload = pendingSelectedPayload;
    pendingSelectedPayload = null;
    if (payload) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (target) {
        selectedDomEl = target;
        childHistoryStack = [];
      }
      freezeDynamicMenu = Boolean(payload.elementContext?.isDynamic);
      focusedIssueState = { elementContext: payload.elementContext, scrollSeq: focusedIssueState.scrollSeq };
      renderFocusedIssueOverlay(false);
      report('ELEMENT_SELECTED', payload.elementContext.label, payload);
    }
  }, true);

  let textSyncTimer;
  const textObserver = new MutationObserver((mutations) => {
    const hasExternalMutation = mutations.some((m) => !isProoflyUiNode(m.target));
    if (!hasExternalMutation) return;
    clearTimeout(textSyncTimer);
    textSyncTimer = setTimeout(() => {
      applySharedTextEdits();
      scheduleElementOverlays();
    }, 60);
  });
  textObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['data-state', 'aria-expanded', 'open', 'hidden'],
  });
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
  const releaseTextEdits = () => {
    if (textEditsReleased) return;
    textEditsReleased = true;
    applySharedTextEdits();
  };
  // Let hydration that starts on `load` finish first; never wait longer than a few seconds.
  const releaseAfterSettle = () => setTimeout(releaseTextEdits, 600);
  if (document.readyState === 'complete') releaseAfterSettle();
  else window.addEventListener('load', releaseAfterSettle, { once: true });
  setTimeout(releaseTextEdits, 8000);
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    // Back/forward can restore the same JS realm from the browser cache.
    // Give that activation a new identity so the host accepts it again.
    documentId = createDocumentId();
    sequence = 0;
    navigating = false;
    report('HELLO');
    report('LOADED', upstreamUrl());
    scheduleGeometry();
  });
  reportGeometry();
}
