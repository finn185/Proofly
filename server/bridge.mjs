// Runs before upstream scripts. This bridge reports preview health, never authorization.
export function previewBridge(config) {
  const NativeURL = window.URL;
  const previewBase = config.previewBase;
  const resourcePrefix = '/__proofly__/resource/';
  let sequence = 0;
  let currentUrl = config.documentUrl;
  // The gateway may only know the app origin through proxy headers, and sandbox
  // proxies (Bolt.new, StackBlitz) can disagree about the scheme. In remote mode
  // the session id + nonce authenticate the message, so a narrow target origin
  // would only risk silently dropping every report.
  const messageTarget = config.remote ? '*' : config.appOrigin;
  const report = (type, detail = '', payload = {}) => {
    if (type === 'NAVIGATED' || type === 'LOADED') {
      const url = new NativeURL(detail);
      payload.pagePath = url.pathname + url.search + (/^#(?:\/|!)/.test(url.hash) ? url.hash : '');
    }
    parent.postMessage({
      protocol: 'proofly-preview-v1', sessionId: config.sessionId, nonce: config.nonce,
      seq: ++sequence, type, detail: String(detail).slice(0, 300), ...payload,
    }, messageTarget);
  };
  const upstreamUrl = () => {
    const actual = new NativeURL(location.href);
    if (!actual.pathname.startsWith(resourcePrefix)) return new NativeURL(actual.pathname + actual.search + actual.hash, config.upstreamOrigin).href;
    return currentUrl;
  };
  function rewrite(value) {
    const text = String(value);
    if (/^(?:data:|blob:|#)/i.test(text)) return text;
    const url = new NativeURL(text, upstreamUrl());
    if (url.href.startsWith(previewBase)) return url.href;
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
      if (!['GET', 'HEAD'].includes(method)) { report('BLOCKED', 'Bản xem trước chỉ hỗ trợ đọc dữ liệu (GET/HEAD).'); return Promise.reject(new TypeError('Read-only preview')); }
      const url = rewrite(input instanceof Request ? input.url : input);
      // Upstream credentials and client-supplied authorization are never needed.
      return originalFetch(url, { method, signal: options.signal, credentials: 'omit', redirect: 'follow' });
    } catch (error) { return Promise.reject(error); }
  };
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (!['GET', 'HEAD'].includes(String(method).toUpperCase())) { report('BLOCKED', 'Bản xem trước không hỗ trợ gửi biểu mẫu hoặc thao tác ghi dữ liệu.'); throw new TypeError('Read-only preview'); }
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
  document.addEventListener('submit', (event) => { event.preventDefault(); event.stopImmediatePropagation(); report('BLOCKED', 'Biểu mẫu, đăng nhập và thanh toán chưa được hỗ trợ trong bản xem trước.'); }, true);
  document.addEventListener('click', (event) => {
    const anchor = event.target instanceof Element ? event.target.closest('a') : null;
    if (!anchor) return;
    try {
      if (anchor.hasAttribute('data-proofly-blocked')) throw new Error('blocked');
      const url = new NativeURL(rewrite(anchor.getAttribute('href') ?? '#'), location.href);
      if (url.pathname.startsWith(resourcePrefix) || !['http:', 'https:'].includes(url.protocol)) throw new Error('blocked');
      anchor.removeAttribute('target'); anchor.removeAttribute('download');
      originalAttribute.call(anchor, 'href', url.href);
      if (url.pathname !== location.pathname || url.search !== location.search) queueMicrotask(() => {
        if (!event.defaultPrevented) report('NAVIGATING');
      });
    } catch { event.preventDefault(); event.stopImmediatePropagation(); report('BLOCKED', 'Liên kết này nằm ngoài phạm vi website đang xem.'); }
  }, true);
  try { navigator.sendBeacon = () => false; } catch { /* CSP also restricts outgoing traffic. */ }
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.reject(new TypeError('Service workers are unavailable in preview')); } catch { /* worker-src none also enforces this. */ }
  window.addEventListener('message', (event) => {
    const message = event.data;
    // In remote mode the host posts with target '*', so the received origin is the
    // app origin exactly as the browser sees it and can differ from the origin the
    // gateway inferred from proxy headers. Source + session id + nonce still pin
    // the message to this preview.
    const trustedOrigin = config.remote || event.origin === config.appOrigin;
    if (event.source !== parent || !trustedOrigin || message?.protocol !== 'proofly-preview-v1'
      || message.sessionId !== config.sessionId || message.nonce !== config.nonce) return;
    if (message.type === 'PING') { report('ALIVE'); scheduleGeometry(); }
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
      const destination = new NativeURL(message.path, previewBase);
      if (destination.href.startsWith(previewBase) && !destination.pathname.startsWith(resourcePrefix)) location.href = destination.href;
    }
  });
  let reportedLoaded = false;
  const markLoaded = () => {
    if (reportedLoaded) return;
    reportedLoaded = true;
    try {
      report('LOADED', upstreamUrl());
    } catch {
      report('LOADED', location.href);
    }
    reportGeometry();
  };
  const checkReady = () => {
    if (reportedLoaded) return;
    const body = document.body;
    if (body && (body.children.length > 0 || body.scrollHeight > 50)) {
      markLoaded();
    }
  };
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    markLoaded();
  } else {
    document.addEventListener('DOMContentLoaded', markLoaded, { once: true });
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive' || document.readyState === 'complete') {
        markLoaded();
      } else {
        checkReady();
      }
    });
  }
  window.addEventListener('load', markLoaded, { once: true });
  const fastReadiness = setInterval(() => {
    if (reportedLoaded || document.readyState === 'complete') {
      clearInterval(fastReadiness);
      return;
    }
    checkReady();
  }, 100);
  setTimeout(() => clearInterval(fastReadiness), 8_000);
  report('HELLO');
  reportGeometry();
}
