import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { publicUrl, ProxyError, safeError } from './policy.mjs';
import { fetchPublic } from './upstream.mjs';
import { RESOURCE_PREFIX, rewriteCss, rewriteHtml, rewriteJs } from './rewrite.mjs';

const SESSION_TTL = 20 * 60_000;
const API = '/api/preview-sessions';
const json = (response, status, body) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  response.end(JSON.stringify(body));
};
const wwwRedirect = (next, previous) => next.hostname.replace(/^www\./, '') === previous.hostname.replace(/^www\./, '');
const text = (result) => {
  const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(result.headers['content-type'] ?? '')?.[1] ?? 'utf-8';
  try { return new TextDecoder(charset).decode(result.body); }
  catch { throw new ProxyError('REWRITE_UNSUPPORTED', 'Website dùng bảng mã chưa hỗ trợ.'); }
};

export async function createGateway() {
  const sessions = new Map();
  let creationWindow = 0;
  let creations = 0;
  const gateway = createServer((request, response) => {
    void servePreview(request, response).catch((error) => {
      if (!response.headersSent) json(response, safeError(error).status, { error: safeError(error).code, message: safeError(error).message });
      else response.destroy();
    });
  });
  gateway.requestTimeout = 25_000;
  gateway.headersTimeout = 10_000;
  gateway.maxConnections = 64;
  gateway.on('upgrade', (_request, socket) => socket.destroy());
  let port = 0;
  try {
    await new Promise((resolve, reject) => {
      gateway.once('error', reject);
      gateway.listen(0, '127.0.0.1', () => {
        port = gateway.address()?.port ?? 0;
        resolve();
      });
    });
  } catch {
    // In restricted sandboxes like WebContainers, standalone loopback listening is skipped
    port = 0;
  }
  const sweep = setInterval(() => {
    for (const [id, session] of sessions) if (session.expiresAt <= Date.now()) sessions.delete(id);
  }, 60_000);
  sweep.unref?.();

  async function prepare(session) {
    try {
      const result = await fetchPublic(session.websiteUrl, { allowRedirect: wwwRedirect });
      if (result.status >= 400) throw new ProxyError('UPSTREAM_ERROR', `Website trả về lỗi HTTP ${result.status}. Trang có thể yêu cầu đăng nhập hoặc chặn truy cập tự động.`, 502);
      if (!/^text\/html\b/i.test(result.headers['content-type'] ?? '')) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'URL cần trỏ tới một trang HTML công khai.');
      session.origin = result.url.origin;
      session.entry = result.url.pathname + result.url.search + result.url.hash;
      session.initialHtml = await rewriteHtml(text(result), result.url.href, session);
      // This is preview availability, not the product's full review READY contract.
      session.status = 'PREVIEW_AVAILABLE';
    } catch (error) {
      const failure = safeError(error);
      session.status = failure.status >= 500 ? 'TEMPORARY_ERROR' : 'UNSUPPORTED';
      session.error = { code: failure.code, message: failure.message };
      // The UI only shows a user-facing sentence; the terminal keeps the real cause.
      console.warn(`[proofly] preview failed for ${session.websiteUrl}: ${failure.code} ${failure.message}`
        + (error instanceof ProxyError ? '' : ` (${error?.message ?? error})`));
    }
  }

  async function servePreview(request, response) {
    const rawHost = request.headers.host ?? '';
    const forwardedHost = typeof request.headers['x-forwarded-host'] === 'string'
      ? request.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
    const effectiveHost = forwardedHost || rawHost;
    const id = /^([a-f0-9]{40})\.localhost:\d+$/.exec(rawHost)?.[1]
      ?? /^\/__proofly__\/s\/([a-f0-9]{40})(?:\/|\?|$)/.exec(request.url ?? '')?.[1];
    const session = sessions.get(id);
    const remote = session?.remote === true;
    const previewHost = session ? new URL(session.previewOrigin).host : '';
    // Remote sessions are addressed by path on whatever host the sandbox proxy
    // presents, so the 40-hex session id is the capability and the host is not
    // comparable. Local sessions keep the strict per-session host check.
    const hostMismatch = !remote && rawHost !== previewHost && effectiveHost !== previewHost;
    if (!session || hostMismatch || session.expiresAt <= Date.now()) {
      throw new ProxyError('PROXY_SESSION_EXPIRED', 'Phiên xem trước đã hết hạn. Hãy quay lại Proofly và kết nối lại.', 410);
    }
    if (!['GET', 'HEAD'].includes(request.method) || request.headers['service-worker']) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'Bản xem trước chỉ hỗ trợ GET/HEAD, không hỗ trợ Service Worker.', 405);
    if (session.status !== 'PREVIEW_AVAILABLE') throw new ProxyError('PROXY_PROBING', 'Website chưa sẵn sàng để xem trước.', 409);
    // Entry-document requests are recorded so the app can tell "the iframe never
    // reached the gateway" apart from "the iframe loaded but its script never
    // reported". `sec-fetch-dest` is not reliable here (proxies and dev servers may
    // drop it), so the session-scoped entry path is compared instead.
    const basePath = remote ? new URL(session.previewOrigin).pathname : '';
    const requestTarget = (request.url ?? '').split('#')[0];
    if (request.method === 'GET' && requestTarget === basePath + session.entry.split('#')[0] && request.headers['x-proofly-probe'] !== '1') {
      const started = Date.now();
      const entry = { at: Date.now(), method: request.method, url: request.url, host: rawHost, status: 0 };
      session.diagnostics.push(entry);
      if (session.diagnostics.length > 20) session.diagnostics.shift();
      response.once('finish', () => {
        entry.status = response.statusCode ?? 0;
        console.info(`[proofly] document ${request.method} ${request.url} host=${rawHost} -> ${entry.status} ${Date.now() - started}ms`);
      });
    }
    if (Date.now() - session.window > 60_000) { session.window = Date.now(); session.requests = 0; }
    if (++session.requests > 900 || session.active >= 40) throw new ProxyError('RATE_LIMITED', 'Quá nhiều yêu cầu xem trước. Vui lòng thử lại.', 429);
    session.active++;
    try {
      const base = new URL(session.previewOrigin);
      const url = new URL(request.url, session.previewOrigin);
      if (url.origin !== base.origin) throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Địa chỉ không nằm trong phiên xem trước.');
      const prefix = remote ? base.pathname : '';
      const path = remote ? url.pathname.slice(prefix.length) || '/' : url.pathname;
      let target;
      const resource = /^\/__proofly__\/resource\/([0-9]+)(\/.*)$/.exec(path);
      if (path.startsWith('/__proofly__/') && !resource) throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Tài nguyên không thuộc phiên xem trước.');
      if (resource) {
        const origin = [...session.resources].find(([, value]) => value === resource[1])?.[0];
        if (!origin) throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Nguồn tài nguyên không được phép.');
        target = origin + resource[2] + url.search;
      } else target = session.origin + path + url.search;
      if (/(?:^|\/)(?:logout|signout|checkout|payment|delete|remove|add_to_cart|delete_cart)(?:\/|$)/i.test(new URL(target).pathname)) {
        throw new ProxyError('UNSUPPORTED_CAPABILITY', 'Thao tác tài khoản, giỏ hàng và thanh toán chưa được hỗ trợ.');
      }
      // A sandboxed remote frame has an opaque origin. Explicit session URLs and
      // credential-free CORS let modules/fonts/fetch load without granting it access
      // to the application's origin, storage or APIs.
      const source = remote ? `${session.previewOrigin}/` : "'self'";
      const securityHeaders = {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
        'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), clipboard-read=(), clipboard-write=()',
        'content-security-policy': `default-src 'none'; script-src ${source} 'unsafe-inline' 'unsafe-eval'; style-src ${source} 'unsafe-inline'; img-src ${source} data: blob:; font-src ${source} data:; media-src ${source} blob:; connect-src ${source}; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri ${source}; form-action 'none'; frame-ancestors ${session.frameAncestors.join(' ')}; sandbox allow-scripts${remote ? '' : ' allow-same-origin'}`,
        ...(remote ? { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } : {}),
      };
      if (!resource && path + url.search === session.entry.split('#')[0] && session.initialHtml) {
        const initialHtml = session.initialHtml;
        // `x-proofly-probe` is the app checking the response before mounting the
        // iframe; it must not consume the cached document the iframe still needs.
        if (request.method === 'GET' && request.headers['x-proofly-probe'] !== '1') session.initialHtml = null;
        response.writeHead(200, { ...securityHeaders, 'content-type': 'text/html; charset=utf-8' });
        response.end(request.method === 'HEAD' ? undefined : initialHtml);
        return;
      }
      const result = await fetchPublic(target, { method: request.method, allowRedirect: (next) => next.origin === session.origin || session.resources.has(next.origin) });
      if (result.url.href !== target) {
        response.writeHead(302, { ...securityHeaders, location: result.url.origin === session.origin
          ? session.previewOrigin + result.url.pathname + result.url.search
          : session.previewOrigin + RESOURCE_PREFIX + session.resources.get(result.url.origin) + result.url.pathname + result.url.search });
        response.end(); return;
      }
      if (request.method === 'HEAD') {
        response.writeHead(result.status, { ...securityHeaders, 'content-type': result.headers['content-type'] ?? 'application/octet-stream' });
        response.end(); return;
      }
      let type = result.headers['content-type'] ?? 'application/octet-stream';
      let body = result.body;
      if (/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type)) {
        if (resource) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'Không cho phép điều hướng tới trang HTML từ nguồn tài nguyên phụ.');
        body = await rewriteHtml(text(result), result.url.href, session); type = 'text/html; charset=utf-8';
      } else if (/^text\/css\b/i.test(type)) {
        body = rewriteCss(text(result), result.url.href, session); type = 'text/css; charset=utf-8';
      } else if (/^(?:text|application)\/(?:javascript|ecmascript|x-javascript)\b/i.test(type)) {
        body = await rewriteJs(text(result), result.url.href, session); type = 'application/javascript; charset=utf-8';
      } else if (!/^(?:image\/|font\/|audio\/|video\/|text\/plain\b|application\/(?:json|[^;]+\+json|octet-stream|wasm|vnd\.ms-fontobject|x-font-))/i.test(type)) {
        throw new ProxyError('UNSUPPORTED_CAPABILITY', 'Loại tài nguyên này chưa được hỗ trợ.');
      }
      response.writeHead(result.status, { ...securityHeaders, 'content-type': type });
      response.end(request.method === 'HEAD' ? undefined : body);
    } finally { session.active--; }
  }

  async function handleApi(request, response) {
    const rawHost = request.headers.host ?? '';
    const forwardedHost = typeof request.headers['x-forwarded-host'] === 'string'
      ? request.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
    const host = forwardedHost || rawHost;

    const isContainer = Boolean(
      process.versions?.webcontainer ||
      process.env?.BOLT ||
      process.env?.STACKBLITZ ||
      forwardedHost ||
      request.headers['x-forwarded-for'] ||
      request.headers.forwarded ||
      request.headers['x-real-ip']
    );

    // The current application has no account auth: block explicit cross-site calls in pure local mode.
    if (!isContainer && request.headers['sec-fetch-site'] === 'cross-site') {
      throw new ProxyError('LOCAL_GATEWAY_ONLY', 'Gateway chỉ nhận yêu cầu từ cùng website của ứng dụng.', 403);
    }

    const forwardedProto = typeof request.headers['x-forwarded-proto'] === 'string'
      ? request.headers['x-forwarded-proto'].split(',')[0].trim()
      : (request.headers['x-forwarded-ssl'] === 'on' || request.socket?.encrypted ? 'https' : 'http');
    const appOrigin = `${forwardedProto}://${host}`;
    const path = new URL(request.url, appOrigin).pathname;

    // WebContainers can rewrite every request header to localhost. The browser
    // declares the public origin used for framing and bridge messages instead.
    const parseOrigin = (value) => {
      if (typeof value !== 'string' || !value || value === 'null' || value.length > 512) return null;
      let url;
      try { url = new URL(value); } catch { return null; }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.origin !== value) return null;
      return url.origin;
    };
    const browserOrigin = parseOrigin(request.headers.origin);

    if (request.method === 'POST' && path === API) {
      let sameSiteOrigin = false;
      if (isContainer) {
        sameSiteOrigin = true;
      } else {
        try {
          const originHost = new URL(request.headers.origin ?? '').host;
          sameSiteOrigin = originHost === host || originHost === rawHost;
        } catch {
          sameSiteOrigin = !request.headers.origin;
        }
        // A proxy that rewrites `Host` to loopback makes the two hosts differ even
        // though the browser issued a same-origin request. `sec-fetch-site` is set by
        // the browser itself, so it cannot be forged by page script.
        if (!sameSiteOrigin && browserOrigin && request.headers['sec-fetch-site'] === 'same-origin') sameSiteOrigin = true;
      }

      if (!sameSiteOrigin || !/^application\/json\b/.test(request.headers['content-type'] ?? '')) {
        throw new ProxyError('INVALID_ORIGIN', 'Yêu cầu kết nối không hợp lệ.', 403);
      }
      if (Date.now() - creationWindow > 60_000) { creationWindow = Date.now(); creations = 0; }
      if (++creations > 20 || sessions.size >= 80) throw new ProxyError('RATE_LIMITED', 'Bạn tạo quá nhiều phiên xem trước. Vui lòng thử lại sau.', 429);
      let raw = '';
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 8192) throw new ProxyError('INVALID_REQUEST', 'Yêu cầu vượt giới hạn.', 413);
      }
      let input;
      try { input = JSON.parse(raw); } catch { throw new ProxyError('INVALID_REQUEST', 'Dữ liệu không hợp lệ.', 400); }
      if (!input || typeof input.websiteUrl !== 'string' || typeof input.projectId !== 'string' || input.projectId.length > 100) throw new ProxyError('INVALID_REQUEST', 'Thiếu thông tin dự án.', 400);
      const websiteUrl = publicUrl(input.websiteUrl);
      // The page's own declaration wins: inside a WebContainer every request header
      // says `localhost`, so the browser is the only source of the public origin.
      const declaredOrigin = parseOrigin(input.appOrigin);
      const sessionOrigin = declaredOrigin ?? browserOrigin ?? appOrigin;
      // frame-ancestors checks EVERY ancestor, including Bolt's editor and its
      // intermediate preview frames. Only exact, validated origins are accepted.
      const ancestors = input.ancestorOrigins ?? [];
      if (!Array.isArray(ancestors) || ancestors.length > 16 || ancestors.some((origin) => !parseOrigin(origin))) {
        throw new ProxyError('INVALID_REQUEST', 'Danh sách trang cha của bản xem trước không hợp lệ.', 400);
      }
      const frameAncestors = [...new Set([sessionOrigin, ...ancestors])];
      // Replacing a target revokes previous sessions for this project.
      for (const [id, previous] of sessions) if (previous.projectId === input.projectId && previous.appOrigin === sessionOrigin) sessions.delete(id);
      const id = randomBytes(20).toString('hex');
      // A page whose origin differs from this request's Host proves the app sits
      // behind a proxy, so per-session `*.localhost` hosts are unreachable and the
      // preview must be path-scoped instead.
      const declaredHost = declaredOrigin ? new URL(declaredOrigin).host : (browserOrigin ? new URL(browserOrigin).host : '');
      const proxied = Boolean(declaredHost && declaredHost !== rawHost && declaredHost !== host);
      const remote = !port || isContainer || proxied || !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host);
      const session = {
        id, nonce: randomBytes(20).toString('hex'), projectId: input.projectId,
        websiteUrl: websiteUrl.href, origin: websiteUrl.origin, appOrigin: sessionOrigin, frameAncestors, remote,
        previewOrigin: remote ? `${sessionOrigin}/__proofly__/s/${id}` : `http://${id}.localhost:${port}`,
        resources: new Map(),
        status: 'PROBING', expiresAt: Date.now() + SESSION_TTL,
        requests: 0, window: Date.now(), active: 0, diagnostics: [],
      };
      sessions.set(id, session);
      json(response, 201, { id, status: session.status, expiresAt: session.expiresAt });
      void prepare(session);
    } else {
      const id = new RegExp(`^${API}/([a-f0-9]{40})$`).exec(path)?.[1];
      const session = sessions.get(id);
      const sessionHost = session ? new URL(session.appOrigin).host : '';
      const hostMismatch = !session?.remote && sessionHost !== host && sessionHost !== rawHost;
      if (!session || hostMismatch || session.expiresAt <= Date.now()) {
        throw new ProxyError('PROXY_SESSION_EXPIRED', 'Phiên xem trước đã hết hạn. Hãy kết nối lại.', 410);
      }
      if (request.method === 'DELETE') { sessions.delete(id); response.writeHead(204); response.end(); return; }
      if (request.method !== 'GET') throw new ProxyError('METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.', 405);
      const debug = new URL(request.url, appOrigin).searchParams.get('debug') === '1';
      json(response, 200, { id, status: session.status, error: session.error, expiresAt: session.expiresAt,
        ...(debug ? { diagnostics: session.diagnostics.slice(-10) } : {}),
        ...(session.status === 'PREVIEW_AVAILABLE' ? { previewUrl: session.previewOrigin + session.entry, nonce: session.nonce } : {}),
      });
    }
  }

  return {
    middleware(request, response, next) {
      if (request.url?.startsWith('/__proofly__/s/')) {
        void servePreview(request, response).catch((error) => {
          const failure = safeError(error);
          if (failure.status >= 500) console.warn(`[proofly] preview request ${request.url} failed: ${failure.code} (${error?.message ?? error})`);
          if (!response.headersSent) json(response, failure.status, { error: failure.code, message: failure.message });
          else response.destroy();
        });
        return;
      }
      if (!request.url?.startsWith(API)) return next();
      void handleApi(request, response).catch((error) => {
        const failure = safeError(error);
        if (!response.headersSent) json(response, failure.status, { error: failure.code, message: failure.message });
      });
    },
    close() {
      clearInterval(sweep);
      sessions.clear();
      try { gateway.closeAllConnections?.(); } catch {}
      try { gateway.close(); } catch {}
    },
  };
}
