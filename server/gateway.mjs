import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, writeFile, unlink, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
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

export function isSameOrLoopbackHost(hostA, hostB) {
  if (!hostA || !hostB) return false;
  if (hostA === hostB) return true;
  const parse = (h) => {
    const parts = h.split(':');
    const port = parts[1] || '';
    const name = parts[0];
    const isLoopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(name);
    return { isLoopback, port };
  };
  const a = parse(hostA);
  const b = parse(hostB);
  return Boolean(a.isLoopback && b.isLoopback && a.port === b.port);
}

export async function createGateway({ publicOrigin, listenLocally = true } = {}) {
  const sessions = new Map();
  let creationWindow = 0;
  let creations = 0;
  const gateway = createServer((request, response) => {
    if (request.url?.startsWith('/api/upload') || request.url?.startsWith('/api/uploads/')) {
      void handleUploads(request, response).catch((error) => previewFailure(request, response, error));
      return;
    }
    void servePreview(request, response).catch((error) => previewFailure(request, response, error));
  });
  gateway.requestTimeout = 25_000;
  gateway.headersTimeout = 10_000;
  gateway.maxConnections = 64;
  gateway.on('upgrade', (_request, socket) => socket.destroy());
  let port = 0;
  if (listenLocally) {
    try {
      await new Promise((resolve, reject) => {
        gateway.once('error', reject);
        gateway.listen(0, '127.0.0.1', () => {
          port = gateway.address()?.port ?? 0;
          resolve();
        });
      });
    } catch {
      // Restricted sandboxes use the application's existing listener instead.
      port = 0;
    }
  }
  const sweep = setInterval(() => {
    for (const [id, session] of sessions) if (session.expiresAt <= Date.now()) sessions.delete(id);
  }, 60_000);
  sweep.unref?.();

  function previewFailure(request, response, error) {
    const failure = safeError(error);
    if (response.headersSent) { response.destroy(); return; }
    if (failure.status >= 500) console.warn(`[proofly] preview request ${request.url} failed: ${failure.code} (${error?.message ?? error})`);
    const documentRequest = request.method === 'GET' && request.headers['x-proofly-probe'] !== '1'
      && (/\btext\/html\b/i.test(request.headers.accept ?? '') || ['document', 'iframe'].includes(request.headers['sec-fetch-dest']));
    if (documentRequest && failure.code === 'PROXY_SESSION_EXPIRED') {
      // Old iframe links are ephemeral, including after a server restart. The
      // parent verifies session status on load and reconnects through the API.
      const returnLink = request.url?.startsWith('/__proofly__/s/')
        ? '<a href="/" target="_top" rel="noreferrer">Quay về Proofly</a>' : '';
      response.writeHead(410, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
        'access-control-allow-origin': '*',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      });
      response.end(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kết nối lại bản xem trước</title><style>body{font:16px/1.6 system-ui;max-width:36rem;margin:12vh auto;padding:24px;color:#334155}a{color:#4f46e5}</style><h1>Phiên xem trước không còn hiệu lực</h1><p>Ứng dụng sẽ tự tạo phiên mới. Nếu đang mở đường dẫn này trong tab riêng, hãy quay về Proofly để mở lại dự án.</p>${returnLink}</html>`);
      return;
    }
    const origin = request.headers.origin || '*';
    response.writeHead(failure.status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
      'access-control-allow-headers': 'Content-Type, x-proofly-probe, Accept, Authorization',
    });
    response.end(JSON.stringify({ error: failure.code, message: failure.message }));
  }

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
    const hostMismatch = !remote && !isSameOrLoopbackHost(rawHost, previewHost) && !isSameOrLoopbackHost(effectiveHost, previewHost);
    if (!session || session.expiresAt <= Date.now()) {
      throw new ProxyError('PROXY_SESSION_EXPIRED', 'Phiên xem trước đã hết hạn. Hãy quay lại Proofly và kết nối lại.', 410);
    }
    if (hostMismatch) throw new ProxyError('PROXY_ORIGIN_MISMATCH', 'Địa chỉ host không khớp phiên xem trước. Hãy mở lại dự án từ Proofly.', 403);
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, HEAD, OPTIONS',
        'access-control-allow-headers': 'Content-Type, x-proofly-probe, Accept, Range',
        'access-control-max-age': '86400',
        'cache-control': 'no-store',
      });
      response.end();
      return;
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
      process.env?.RAILWAY_ENVIRONMENT ||
      process.env?.RAILWAY_PUBLIC_DOMAIN ||
      forwardedHost ||
      request.headers['x-forwarded-for'] ||
      request.headers.forwarded ||
      request.headers['x-real-ip']
    );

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

    const allowedOriginsEnv = process.env.PROOFLY_ALLOWED_ORIGINS
      ? process.env.PROOFLY_ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
      : null;

    const isOriginAllowed = (origin) => {
      if (!origin) return true;
      if (allowedOriginsEnv?.includes('*')) return true;
      if (allowedOriginsEnv?.includes(origin)) return true;
      if (publicOrigin && origin === publicOrigin) return true;
      try {
        const u = new URL(origin);
        if (['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) return true;
        if (u.hostname.endsWith('.pages.dev') || u.hostname.endsWith('.workers.dev') || u.hostname.endsWith('.railway.app')) return true;
        if (!allowedOriginsEnv && u.protocol === 'https:') return true;
      } catch {
        return false;
      }
      return false;
    };

    if (request.method === 'OPTIONS') {
      const origin = browserOrigin && isOriginAllowed(browserOrigin) ? browserOrigin : (request.headers.origin || '*');
      response.writeHead(204, {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
        'access-control-allow-headers': 'Content-Type, x-proofly-probe, Accept, Authorization',
        'access-control-max-age': '86400',
        'cache-control': 'no-store',
      });
      response.end();
      return;
    }

    const corsOrigin = browserOrigin && isOriginAllowed(browserOrigin) ? browserOrigin : '*';
    const sendApiJson = (status, body) => {
      response.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'access-control-allow-origin': corsOrigin,
        'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
        'access-control-allow-headers': 'Content-Type, x-proofly-probe, Accept, Authorization',
      });
      response.end(JSON.stringify(body));
    };

    if (!isContainer && request.headers['sec-fetch-site'] === 'cross-site' && browserOrigin && !isOriginAllowed(browserOrigin)) {
      throw new ProxyError('LOCAL_GATEWAY_ONLY', 'Gateway chỉ nhận yêu cầu từ cùng website của ứng dụng hoặc origin được phép.', 403);
    }

    if (browserOrigin && !isOriginAllowed(browserOrigin)) {
      throw new ProxyError('INVALID_ORIGIN', 'Gateway chỉ nhận yêu cầu từ origin đã cấu hình của Proofly.', 403);
    }

    if (request.method === 'POST' && path === API) {
      let sameSiteOrigin = false;
      if (isContainer || (browserOrigin && isOriginAllowed(browserOrigin))) {
        sameSiteOrigin = true;
      } else {
        try {
          const originHost = new URL(request.headers.origin ?? '').host;
          sameSiteOrigin = originHost === host || originHost === rawHost || isSameOrLoopbackHost(originHost, host) || isSameOrLoopbackHost(originHost, rawHost);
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
      const declaredOrigin = parseOrigin(input.appOrigin);
      if (declaredOrigin && !isOriginAllowed(declaredOrigin)) {
        throw new ProxyError('INVALID_ORIGIN', 'Origin ứng dụng không nằm trong danh sách được phép.', 403);
      }
      const frontendOrigin = declaredOrigin ?? browserOrigin ?? appOrigin;
      const gatewayOrigin = publicOrigin ?? appOrigin;
      const ancestors = input.ancestorOrigins ?? [];
      if (!Array.isArray(ancestors) || ancestors.length > 16 || ancestors.some((origin) => !parseOrigin(origin))) {
        throw new ProxyError('INVALID_REQUEST', 'Danh sách trang cha của bản xem trước không hợp lệ.', 400);
      }
      const frameAncestors = [...new Set([frontendOrigin, gatewayOrigin, ...ancestors])];
      const id = randomBytes(20).toString('hex');
      const declaredHost = declaredOrigin ? new URL(declaredOrigin).host : (browserOrigin ? new URL(browserOrigin).host : '');
      const proxied = Boolean(declaredHost && declaredHost !== rawHost && declaredHost !== host);
      const remote = !port || isContainer || proxied || !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host);
      const session = {
        id, nonce: randomBytes(20).toString('hex'), projectId: input.projectId,
        websiteUrl: websiteUrl.href, origin: websiteUrl.origin,
        appOrigin: frontendOrigin,
        frameAncestors, remote,
        previewOrigin: remote ? `${gatewayOrigin}/__proofly__/s/${id}` : `http://${id}.localhost:${port}`,
        resources: new Map(),
        status: 'PROBING', expiresAt: Date.now() + SESSION_TTL,
        requests: 0, window: Date.now(), active: 0, diagnostics: [],
      };
      sessions.set(id, session);
      sendApiJson(201, { id, status: session.status, expiresAt: session.expiresAt });
      void prepare(session);
    } else {
      const id = new RegExp(`^${API}/([a-f0-9]{40})$`).exec(path)?.[1];
      const session = sessions.get(id);
      const sessionHost = session ? new URL(session.appOrigin).host : '';
      const hostMismatch = !session?.remote && !isSameOrLoopbackHost(sessionHost, host) && !isSameOrLoopbackHost(sessionHost, rawHost);
      if (!session || session.expiresAt <= Date.now()) {
        throw new ProxyError('PROXY_SESSION_EXPIRED', 'Phiên xem trước đã hết hạn. Hãy kết nối lại.', 410);
      }
      if (hostMismatch) throw new ProxyError('PROXY_ORIGIN_MISMATCH', 'Địa chỉ host không khớp phiên xem trước. Hãy mở lại dự án từ Proofly.', 403);
      if (request.method === 'DELETE') {
        sessions.delete(id);
        response.writeHead(204, {
          'access-control-allow-origin': corsOrigin,
          'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
          'access-control-allow-headers': 'Content-Type, x-proofly-probe, Accept, Authorization',
          'cache-control': 'no-store',
        });
        response.end();
        return;
      }
      if (request.method !== 'GET') throw new ProxyError('METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.', 405);
      const debug = new URL(request.url, appOrigin).searchParams.get('debug') === '1';
      sendApiJson(200, { id, status: session.status, error: session.error, expiresAt: session.expiresAt,
        ...(debug ? { diagnostics: session.diagnostics.slice(-10) } : {}),
        ...(session.status === 'PREVIEW_AVAILABLE' ? { previewUrl: session.previewOrigin + session.entry, nonce: session.nonce } : {}),
      });
    }
  }

  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  try {
    await mkdir(uploadsDir, { recursive: true });
  } catch {}

  async function handleUploads(request, response) {
    const rawUrl = request.url || '';
    const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;
    const origin = request.headers.origin || '*';

    // CORS preflight
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
        'access-control-allow-headers': 'Content-Type, Accept, Authorization',
        'access-control-max-age': '86400',
      });
      response.end();
      return;
    }

    // 1. Serving uploaded files: GET /api/uploads/:filename
    if (request.method === 'GET' && pathname.startsWith('/api/uploads/')) {
      const filename = path.basename(pathname.slice('/api/uploads/'.length));
      if (!filename || !/^[a-zA-Z0-9_.-]+$/.test(filename)) {
        json(response, 400, { error: 'INVALID_FILENAME', message: 'Tên file không hợp lệ.' });
        return;
      }
      const filePath = path.join(uploadsDir, filename);
      let fileStat;
      try {
        fileStat = await stat(filePath);
      } catch {
        json(response, 404, { error: 'NOT_FOUND', message: 'Không tìm thấy file ảnh.' });
        return;
      }
      if (!fileStat.isFile()) {
        json(response, 404, { error: 'NOT_FOUND', message: 'Không tìm thấy file ảnh.' });
        return;
      }
      const ext = path.extname(filename).toLowerCase();
      const contentTypes = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
      };
      const contentType = contentTypes[ext] || 'application/octet-stream';
      response.writeHead(200, {
        'content-type': contentType,
        'content-length': fileStat.size,
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
        'access-control-allow-origin': origin,
      });
      createReadStream(filePath).pipe(response);
      return;
    }

    // 2. Deleting uploaded file: DELETE /api/uploads/:filename
    if (request.method === 'DELETE' && pathname.startsWith('/api/uploads/')) {
      const filename = path.basename(pathname.slice('/api/uploads/'.length));
      if (!filename || !/^[a-zA-Z0-9_.-]+$/.test(filename)) {
        json(response, 400, { error: 'INVALID_FILENAME', message: 'Tên file không hợp lệ.' });
        return;
      }
      const filePath = path.join(uploadsDir, filename);
      try {
        await unlink(filePath);
      } catch {}
      json(response, 200, { ok: true, deleted: filename });
      return;
    }

    // 3. Uploading file: POST /api/upload
    if (request.method === 'POST' && (pathname === '/api/upload' || pathname === '/api/upload/')) {
      const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
      const chunks = [];
      let totalSize = 0;

      for await (const chunk of request) {
        totalSize += chunk.length;
        if (totalSize > MAX_UPLOAD_SIZE) {
          json(response, 413, { error: 'FILE_TOO_LARGE', message: 'Kích thước file vượt quá giới hạn 10MB.' });
          return;
        }
        chunks.push(chunk);
      }

      const bodyBuffer = Buffer.concat(chunks);
      const contentTypeHeader = request.headers['content-type'] || '';
      let fileBuffer = null;
      let originalName = 'upload.png';
      let mimeType = 'image/png';

      if (contentTypeHeader.includes('application/json')) {
        let parsed;
        try {
          parsed = JSON.parse(bodyBuffer.toString('utf-8'));
        } catch {
          json(response, 400, { error: 'INVALID_JSON', message: 'Dữ liệu JSON không hợp lệ.' });
          return;
        }
        const dataStr = parsed.data || parsed.file || '';
        if (!dataStr) {
          json(response, 400, { error: 'MISSING_DATA', message: 'Thiếu dữ liệu file ảnh.' });
          return;
        }
        originalName = parsed.name || 'image.png';
        const match = /^data:([^;]+);base64,(.+)$/.exec(dataStr);
        if (match) {
          mimeType = match[1];
          fileBuffer = Buffer.from(match[2], 'base64');
        } else {
          fileBuffer = Buffer.from(dataStr, 'base64');
          if (parsed.mimeType || parsed.type) mimeType = parsed.mimeType || parsed.type;
        }
      } else if (contentTypeHeader.includes('multipart/form-data')) {
        const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentTypeHeader);
        const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : null;
        if (boundary) {
          const parts = bodyBuffer.toString('binary').split(`--${boundary}`);
          for (const part of parts) {
            if (part.includes('filename="')) {
              const nameMatch = /filename="([^"]+)"/i.exec(part);
              if (nameMatch) originalName = nameMatch[1];
              const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(part);
              if (typeMatch) mimeType = typeMatch[1].trim();
              const headerEnd = part.indexOf('\r\n\r\n');
              if (headerEnd !== -1) {
                const bodyBinary = part.slice(headerEnd + 4, part.lastIndexOf('\r\n'));
                fileBuffer = Buffer.from(bodyBinary, 'binary');
                break;
              }
            }
          }
        }
      } else if (contentTypeHeader.startsWith('image/')) {
        fileBuffer = bodyBuffer;
        mimeType = contentTypeHeader.split(';')[0].trim();
      }

      if (!fileBuffer || fileBuffer.length === 0) {
        json(response, 400, { error: 'NO_FILE', message: 'Không tìm thấy nội dung file để upload.' });
        return;
      }

      const mimeToExt = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/webp': '.webp',
        'image/gif': '.gif',
        'image/svg+xml': '.svg',
      };
      let ext = mimeToExt[mimeType.toLowerCase()];
      if (!ext) {
        const fileExt = path.extname(originalName).toLowerCase();
        if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(fileExt)) {
          ext = fileExt;
        } else {
          json(response, 400, { error: 'INVALID_TYPE', message: 'Định dạng file không hỗ trợ. Chỉ chấp nhận PNG, JPG, WebP, GIF, SVG.' });
          return;
        }
      }

      const fileId = `att_${Date.now()}_${randomBytes(4).toString('hex')}`;
      const savedFilename = `proofly_${Date.now()}_${randomBytes(6).toString('hex')}${ext}`;
      const savePath = path.join(uploadsDir, savedFilename);

      await writeFile(savePath, fileBuffer);

      const fileUrl = `/api/uploads/${savedFilename}`;
      response.writeHead(201, {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': origin,
        'cache-control': 'no-store',
      });
      response.end(JSON.stringify({
        id: fileId,
        url: fileUrl,
        name: originalName,
        size: fileBuffer.length,
        mimeType,
        createdAt: new Date().toISOString(),
      }));
      return;
    }

    json(response, 404, { error: 'NOT_FOUND', message: 'Đường dẫn upload không hợp lệ.' });
  }

  return {
    middleware(request, response, next) {
      if (request.url?.startsWith('/__proofly__/s/')) {
        void servePreview(request, response).catch((error) => previewFailure(request, response, error));
        return;
      }
      if (request.url?.startsWith('/api/upload') || request.url?.startsWith('/api/uploads/')) {
        void handleUploads(request, response).catch((error) => {
          const failure = safeError(error);
          if (!response.headersSent) json(response, failure.status || 500, { error: failure.code || 'UPLOAD_ERROR', message: failure.message });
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
