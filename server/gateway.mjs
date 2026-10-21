import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { constants as zlibConstants, createGzip, gzip as gzipCallback } from 'node:zlib';
import { promisify } from 'node:util';
import { publicUrl, ProxyError, safeError } from './policy.mjs';
import { fetchPublic, openPublic } from './upstream.mjs?v=16';
import { RESOURCE_PREFIX, createHtmlRewriter, getBridgeMtime, rewriteCss, rewriteHtml, rewriteJs } from './rewrite.mjs?v=16';

const SESSION_TTL = 20 * 60_000;
const UPSTREAM_CACHE_TTL = 10 * 60_000;
const API = '/api/preview-sessions';
const COLLAB_API = '/api/collab';
const COLLAB_STORE_FILE = path.resolve(process.cwd(), 'node_modules/.cache/proofly-collab-store.json');

const collabRooms = new Map();
const upstreamEntryCache = new Map();
const upstreamResourceCache = new Map();
const gzip = promisify(gzipCallback);
let collabSaveTimer = null;

// Compress after rewriting: upstream compression was removed before parsing.
// Keep HTML private and uncached; only explicitly immutable static assets may
// be reused by the browser, and never beyond this preview session's lifetime.
async function sendPreviewBody(request, response, status, headers, body) {
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const type = headers['content-type'] ?? '';
  const acceptsGzip = (request.headers['accept-encoding'] ?? '').split(',').some(part => {
    const [encoding, ...parameters] = part.trim().split(';');
    return encoding === 'gzip' && !parameters.some(value => /^\s*q=0(?:\.0*)?\s*$/.test(value));
  });
  const compressible = /^(?:text\/|application\/(?:javascript|json|xml|[^;]+\+json)|image\/svg\+xml)/i.test(type);
  const encoded = request.method !== 'HEAD' && acceptsGzip && compressible && bytes.length >= 1024
    ? await gzip(bytes, { level: 4 }) : null;
  response.writeHead(status, {
    ...headers, vary: 'Accept-Encoding',
    ...(encoded ? { 'content-encoding': 'gzip' } : {}),
    ...(request.method !== 'HEAD' ? { 'content-length': (encoded ?? bytes).length } : {}),
  });
  response.end(request.method === 'HEAD' ? undefined : (encoded ?? bytes));
}

async function fetchUpstreamCached(websiteUrl, options) {
  const now = Date.now();
  const cached = upstreamEntryCache.get(websiteUrl);
  if (cached?.result && cached.expiresAt > now) {
    return cached.result;
  }
  if (cached?.promise && cached.expiresAt > now) {
    return cached.promise;
  }
  const promise = fetchPublic(websiteUrl, options)
    .then((res) => {
      if (res && res.status < 400) {
        if (upstreamEntryCache.size >= 80) upstreamEntryCache.delete(upstreamEntryCache.keys().next().value);
        upstreamEntryCache.set(websiteUrl, { result: res, expiresAt: Date.now() + UPSTREAM_CACHE_TTL });
        // Navigation back to the entry (or its canonical redirect) must share
        // the fetch already performed while opening the project.
        if (res.status === 200 && res.body.byteLength < 2_500_000) {
          for (const key of new Set([websiteUrl, res.url.href])) {
            if (upstreamResourceCache.size >= 400) upstreamResourceCache.delete(upstreamResourceCache.keys().next().value);
            upstreamResourceCache.set(key, { result: res, expiresAt: Date.now() + UPSTREAM_CACHE_TTL });
          }
        }
      } else {
        upstreamEntryCache.delete(websiteUrl);
      }
      return res;
    })
    .catch((err) => {
      upstreamEntryCache.delete(websiteUrl);
      throw err;
    });
  upstreamEntryCache.set(websiteUrl, { promise, expiresAt: now + 30_000 });
  return promise;
}

async function fetchResourceCached(target, options) {
  if ((options?.method ?? 'GET') !== 'GET') {
    return fetchPublic(target, options);
  }
  const now = Date.now();
  const cached = upstreamResourceCache.get(target);
  if (cached?.result && cached.expiresAt > now) {
    return cached.result;
  }
  if (cached?.promise && cached.expiresAt > now) {
    return cached.promise;
  }
  const promise = fetchPublic(target, options)
    .then((result) => {
      if (result && result.status === 200 && result.body && result.body.byteLength < 2_500_000) {
        if (upstreamResourceCache.size > 400) {
          const oldestKey = upstreamResourceCache.keys().next().value;
          if (oldestKey) upstreamResourceCache.delete(oldestKey);
        }
        upstreamResourceCache.set(target, { result, expiresAt: Date.now() + UPSTREAM_CACHE_TTL });
      } else {
        upstreamResourceCache.delete(target);
      }
      return result;
    })
    .catch((err) => {
      upstreamResourceCache.delete(target);
      throw err;
    });
  upstreamResourceCache.set(target, { promise, expiresAt: now + 30_000 });
  return promise;
}

const HTML_TYPE = /^(?:text\/html|application\/xhtml\+xml)\b/i;
const HELD_STREAM_TTL = 30_000;
const MAX_CACHED_DOCUMENT = 2_500_000;

function freshCached(cache, key) {
  const cached = cache.get(key);
  return cached?.result && cached.expiresAt > Date.now() ? cached.result : null;
}

function hasCachedOrPending(cache, key) {
  const cached = cache.get(key);
  return Boolean(cached && (cached.result || cached.promise) && cached.expiresAt > Date.now());
}

async function collectStream(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

// Streams are opened before anyone is guaranteed to read them; an unhandled
// 'error' event would otherwise take the whole gateway down.
function guardStream(opened) {
  opened.stream?.on('error', () => {});
  return opened;
}

function bufferedResult(opened, body) {
  return { url: opened.url, status: opened.status, headers: opened.headers, body };
}

// A finished document is kept so navigating back or opening the project again
// is served without waiting for the website's own (possibly slow) rendering.
function rememberDocument(opened, body, keys, entryKey) {
  if (opened.status !== 200 || body.byteLength >= MAX_CACHED_DOCUMENT) return;
  const result = bufferedResult(opened, body);
  const expiresAt = Date.now() + UPSTREAM_CACHE_TTL;
  for (const key of new Set([...keys, opened.url.href])) {
    if (upstreamResourceCache.size >= 400) upstreamResourceCache.delete(upstreamResourceCache.keys().next().value);
    upstreamResourceCache.set(key, { result, expiresAt });
  }
  if (entryKey) {
    if (upstreamEntryCache.size >= 80) upstreamEntryCache.delete(upstreamEntryCache.keys().next().value);
    upstreamEntryCache.set(entryKey, { result, expiresAt });
  }
}

// Rewrites and forwards an HTML document while the website is still sending it.
// Server-rendered pages commonly flush their shell immediately and keep the
// connection open for seconds while slow data resolves; waiting for the last
// byte made the preview feel frozen even though the page was already usable.
async function streamHtmlDocument(request, response, headers, opened, session, { keys, entryKey }) {
  const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(opened.headers['content-type'] ?? '')?.[1] ?? 'utf-8';
  let decoder;
  try { decoder = new TextDecoder(charset); }
  catch { opened.stream.destroy(); throw new ProxyError('REWRITE_UNSUPPORTED', 'Website uses an unsupported character encoding.'); }
  const acceptsGzip = (request.headers['accept-encoding'] ?? '').split(',').some(part => {
    const [encoding, ...parameters] = part.trim().split(';');
    return encoding.trim() === 'gzip' && !parameters.some(value => /^\s*q=0(?:\.0*)?\s*$/.test(value));
  });
  const kept = [];
  let keptBytes = 0;
  async function* decoded() {
    for await (const chunk of opened.stream) {
      keptBytes += chunk.length;
      if (keptBytes < MAX_CACHED_DOCUMENT) kept.push(chunk); else kept.length = 0;
      const textChunk = decoder.decode(chunk, { stream: true });
      if (textChunk) yield textChunk;
    }
    const tail = decoder.decode();
    if (tail) yield tail;
  }
  response.writeHead(opened.status, {
    ...headers, 'content-type': 'text/html; charset=utf-8', vary: 'Accept-Encoding', 'x-accel-buffering': 'no',
    ...(acceptsGzip ? { 'content-encoding': 'gzip' } : {}),
  });
  response.flushHeaders?.();
  const stages = [Readable.from(decoded()), createHtmlRewriter(opened.url.href, session)];
  // Flush every chunk so rewritten markup reaches the browser immediately.
  if (acceptsGzip) stages.push(createGzip({ level: 4, flush: zlibConstants.Z_SYNC_FLUSH }));
  try {
    await pipeline(...stages, response);
  } catch (error) {
    opened.stream.destroy();
    if (!response.writableEnded) response.destroy();
    if (error?.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.warn(`[proofly] document stream for ${opened.url.href} ended early: ${error?.message ?? error}`);
    return;
  }
  if (keptBytes < MAX_CACHED_DOCUMENT) rememberDocument(opened, Buffer.concat(kept), keys, entryKey);
}

function loadCollabStore() {
  try {
    if (!fs.existsSync(COLLAB_STORE_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(COLLAB_STORE_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return;
    for (const [projectId, data] of Object.entries(parsed)) {
      if (!data || typeof data !== 'object') continue;
      const room = getCollabRoom(projectId);
      if (Array.isArray(data.batches)) {
        for (const b of data.batches) {
          if (b && b.batchId) room.batches.set(b.batchId, b);
        }
      }
      if (Array.isArray(data.versionOps)) {
        for (const op of data.versionOps) {
          if (op && op.opId) room.versionOps.set(op.opId, op);
        }
      }
      if (data.snapshot && typeof data.snapshot === 'object') {
        room.snapshot = { ...room.snapshot, ...data.snapshot };
      }
    }
  } catch {
    // ignore corrupt cache file
  }
}

function scheduleSaveCollabStore() {
  if (collabSaveTimer) return;
  collabSaveTimer = setTimeout(() => {
    collabSaveTimer = null;
    try {
      const dir = path.dirname(COLLAB_STORE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const out = {};
      for (const [projectId, room] of collabRooms.entries()) {
        out[projectId] = {
          batches: [...room.batches.values()].slice(-600),
          versionOps: [...room.versionOps.values()].slice(-200),
          snapshot: room.snapshot,
        };
      }
      fs.writeFileSync(COLLAB_STORE_FILE, JSON.stringify(out), 'utf8');
    } catch {
      // ignore disk write errors in read-only sandboxes
    }
  }, 150);
  collabSaveTimer.unref?.();
}

function getCollabRoom(projectId) {
  let room = collabRooms.get(projectId);
  if (!room) {
    room = {
      batches: new Map(),
      versionOps: new Map(),
      snapshot: {
        issues: [],
        markups: [],
        textEdits: [],
        versions: [],
        pages: [],
        captures: [],
        events: [],
        members: [],
      },
      participants: new Map(),
      clients: new Set(),
    };
    collabRooms.set(projectId, room);
  }
  return room;
}

loadCollabStore();
const json = (response, status, body) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  response.end(JSON.stringify(body));
};
const wwwRedirect = (next, previous) => next.hostname.replace(/^www\./, '') === previous.hostname.replace(/^www\./, '');
const text = (result) => {
  const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(result.headers['content-type'] ?? '')?.[1] ?? 'utf-8';
  try { return new TextDecoder(charset).decode(result.body); }
  catch { throw new ProxyError('REWRITE_UNSUPPORTED', 'Website uses an unsupported character encoding.'); }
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
        ? '<a href="/" target="_top" rel="noreferrer">Return to Proofly</a>' : '';
      response.writeHead(410, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
        'access-control-allow-origin': '*',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      });
      response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Reconnect preview</title><style>body{font:16px/1.6 system-ui;max-width:36rem;margin:12vh auto;padding:24px;color:#334155}a{color:#4f46e5}</style><h1>Preview session expired</h1><p>Proofly will automatically create a new session. If you opened this link in a separate tab, return to Proofly to reopen the project.</p>${returnLink}</html>`);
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
      const cached = freshCached(upstreamEntryCache, session.websiteUrl);
      if (cached) {
        if (cached.status >= 400) throw new ProxyError('UPSTREAM_ERROR', `Website returned HTTP ${cached.status}. The page may require login or block automated access.`, 502);
        if (!HTML_TYPE.test(cached.headers['content-type'] ?? '')) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'URL must point to a public HTML page.');
        session.origin = cached.url.origin;
        session.entry = cached.url.pathname + cached.url.search + cached.url.hash;
        session.initialRawHtml = text(cached);
        session.initialBaseUrl = cached.url.href;
        session.initialBridgeMtime = getBridgeMtime();
        session.initialHtml = await rewriteHtml(session.initialRawHtml, session.initialBaseUrl, session);
      } else {
        // Only the headers are awaited here. The body keeps streaming and is
        // rewritten as the browser requests the document.
        const opened = guardStream(await openPublic(session.websiteUrl, { allowRedirect: wwwRedirect }));
        try {
          if (opened.status >= 400) throw new ProxyError('UPSTREAM_ERROR', `Website returned HTTP ${opened.status}. The page may require login or block automated access.`, 502);
          if (!/^text\/html\b/i.test(opened.headers['content-type'] ?? '')) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'URL must point to a public HTML page.');
          session.origin = opened.url.origin;
          session.entry = opened.url.pathname + opened.url.search + opened.url.hash;
          if (opened.stream) {
            const hold = { opened, timer: setTimeout(() => {
              if (session.entryStream !== hold) return;
              session.entryStream = null;
              // Nobody opened the page in time (for example a pre-warmed session).
              // Finish the download into the cache so the later visit is still instant.
              void collectStream(opened.stream)
                .then((body) => rememberDocument(opened, body, [opened.url.origin + opened.url.pathname + opened.url.search], session.websiteUrl))
                .catch(() => opened.stream.destroy());
            }, HELD_STREAM_TTL) };
            hold.timer.unref?.();
            session.entryStream = hold;
          } else {
            session.initialRawHtml = text(opened);
            session.initialBaseUrl = opened.url.href;
            session.initialBridgeMtime = getBridgeMtime();
            session.initialHtml = await rewriteHtml(session.initialRawHtml, session.initialBaseUrl, session);
          }
        } catch (error) {
          opened.stream?.destroy();
          throw error;
        }
      }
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

  // Pre-warm common demo & test URLs in the background so first visit is 0ms
  setTimeout(() => {
    const demoOrigin = 'https://storefront.saleor.io';
    void fetchUpstreamCached(`${demoOrigin}/`, { allowRedirect: wwwRedirect }).catch(() => {});
    for (const prefix of ['/en/default', '/default-channel']) {
      for (const route of [
        '',
        '/products',
        '/categories/apparel',
        '/categories/accessories',
        '/categories/groceries',
        '/categories/shirts',
        '/categories/t-shirts',
        '/categories/polo-shirts',
        '/categories/hoodies',
        '/categories/gift-cards',
        '/categories/audiobooks',
        '/products/blue-plimsolls',
        '/products/dash-force',
      ]) {
        void fetchResourceCached(demoOrigin + prefix + route, { method: 'GET', allowRedirect: (next) => next.origin === demoOrigin }).catch(() => {});
      }
    }
    void fetchUpstreamCached('https://example.com/', { allowRedirect: wwwRedirect }).catch(() => {});
  }, 50).unref?.();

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
      throw new ProxyError('PROXY_SESSION_EXPIRED', 'Preview session has expired. Return to Proofly and reconnect.', 410);
    }
    if (hostMismatch) throw new ProxyError('PROXY_ORIGIN_MISMATCH', 'Host does not match the preview session. Reopen the project from Proofly.', 403);
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, HEAD, OPTIONS',
        'access-control-allow-headers': 'Content-Type, x-proofly-probe, x-proofly-prefetch, Accept, Range',
        'access-control-max-age': '86400',
        'cache-control': 'no-store',
      });
      response.end();
      return;
    }
    if (!['GET', 'HEAD'].includes(request.method) || request.headers['service-worker']) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'Preview only supports GET/HEAD and does not support Service Workers.', 405);
    if (session.status !== 'PREVIEW_AVAILABLE') throw new ProxyError('PROXY_PROBING', 'Website preview is not ready yet.', 409);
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
    if (++session.requests > 6000 || session.active >= 200) throw new ProxyError('RATE_LIMITED', 'Too many preview requests. Please try again.', 429);
    session.lastActiveAt = Date.now();
    session.active++;
    try {
      const base = new URL(session.previewOrigin);
      const url = new URL(request.url, session.previewOrigin);
      if (url.origin !== base.origin) throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Destination is outside this preview session.');
      const prefix = remote ? base.pathname : '';
      const path = remote ? url.pathname.slice(prefix.length) || '/' : url.pathname;
      let target;
      const resource = /^\/__proofly__\/resource\/([0-9]+)(\/.*)$/.exec(path);
      if (path.startsWith('/__proofly__/') && !resource) throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Resource does not belong to this preview session.');
      if (resource) {
        const origin = [...session.resources].find(([, value]) => value === resource[1])?.[0];
        if (!origin) throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Resource origin is not permitted.');
        target = origin + resource[2] + url.search;
      } else target = session.origin + path + url.search;
      if (/(?:^|\/)(?:logout|signout|checkout|payment|delete|remove|add_to_cart|delete_cart)(?:\/|$)/i.test(new URL(target).pathname)) {
        throw new ProxyError('UNSUPPORTED_CAPABILITY', 'Account, cart, and checkout actions are disabled in preview.');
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
        'content-security-policy': `default-src 'none'; script-src ${source} 'unsafe-inline' 'unsafe-eval'; style-src ${source} 'unsafe-inline'; img-src ${source} https: data: blob:; font-src ${source} https: data:; media-src ${source} https: blob:; connect-src ${source}; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri ${source}; form-action 'none'; frame-ancestors ${session.frameAncestors.join(' ')}; sandbox allow-scripts${remote ? '' : ' allow-same-origin'}`,
        ...(remote ? { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } : {}),
      };
      if (request.headers['x-proofly-prefetch'] === '1') {
        void fetchResourceCached(target, { method: 'GET', allowRedirect: (next) => next.origin === session.origin || session.resources.has(next.origin) }).catch(() => {});
        response.writeHead(200, { ...securityHeaders, 'content-type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><html></html>');
        return;
      }
      if (!resource && request.method === 'GET' && request.headers['x-proofly-probe'] !== '1'
        && path + url.search === session.entry.split('#')[0] && session.entryStream) {
        // First load of the entry page: forward the stream opened while the session was prepared.
        const hold = session.entryStream;
        session.entryStream = null;
        clearTimeout(hold.timer);
        await streamHtmlDocument(request, response, securityHeaders, hold.opened, session, { keys: [target], entryKey: session.websiteUrl });
        return;
      }
      if (!resource && path + url.search === session.entry.split('#')[0] && session.initialHtml) {
        const currentBridgeMtime = getBridgeMtime();
        if (session.initialRawHtml && session.initialBaseUrl && session.initialBridgeMtime !== currentBridgeMtime) {
          session.initialBridgeMtime = currentBridgeMtime;
          session.initialHtml = await rewriteHtml(session.initialRawHtml, session.initialBaseUrl, session);
        }
        const initialHtml = session.initialHtml;
        await sendPreviewBody(request, response, 200, { ...securityHeaders, 'content-type': 'text/html; charset=utf-8' }, initialHtml);
        return;
      }
      const allowRedirect = (next) => next.origin === session.origin || session.resources.has(next.origin);
      const documentRequest = request.method === 'GET' && !resource
        && (/\btext\/html\b/i.test(request.headers.accept ?? '') || ['document', 'iframe'].includes(request.headers['sec-fetch-dest']));
      let result;
      if (documentRequest && session.redirectStreams?.has(target)) {
        const hold = session.redirectStreams.get(target);
        session.redirectStreams.delete(target);
        clearTimeout(hold.timer);
        await streamHtmlDocument(request, response, securityHeaders, hold.opened, session, { keys: [ ...hold.keys, target ] });
        return;
      }
      if (documentRequest && !freshCached(upstreamResourceCache, target)) {
        const opened = guardStream(await openPublic(target, { allowRedirect }));
        if (opened.stream && opened.url.href === target && HTML_TYPE.test(opened.headers['content-type'] ?? '')) {
          await streamHtmlDocument(request, response, securityHeaders, opened, session, { keys: [target] });
          return;
        }
        if (opened.stream && opened.url.href !== target && opened.url.origin === session.origin && HTML_TYPE.test(opened.headers['content-type'] ?? '')) {
          session.redirectStreams ??= new Map();
          const finalHref = opened.url.href;
          const existing = session.redirectStreams.get(finalHref);
          if (existing) { clearTimeout(existing.timer); existing.opened.stream?.destroy(); }
          const timer = setTimeout(() => {
            const cur = session.redirectStreams?.get(finalHref);
            if (!cur || cur.opened !== opened) return;
            session.redirectStreams.delete(finalHref);
            void collectStream(opened.stream)
              .then((body) => rememberDocument(opened, body, [target, finalHref]))
              .catch(() => opened.stream.destroy());
          }, 10_000);
          timer.unref?.();
          session.redirectStreams.set(finalHref, { opened, keys: [target, finalHref], timer });
          response.writeHead(302, { ...securityHeaders, location: session.previewOrigin + opened.url.pathname + opened.url.search });
          response.end();
          return;
        }
        let body = opened.body;
        if (opened.stream) {
          if (opened.url.href === target) body = await collectStream(opened.stream);
          else opened.stream.destroy();
        }
        result = bufferedResult(opened, body ?? Buffer.alloc(0));
        if (result.status === 200 && result.body.byteLength < MAX_CACHED_DOCUMENT && result.url.href === target) {
          upstreamResourceCache.set(target, { result, expiresAt: Date.now() + UPSTREAM_CACHE_TTL });
        }
      } else {
        result = await fetchResourceCached(target, { method: request.method, allowRedirect });
      }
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
        if (resource) throw new ProxyError('UNSUPPORTED_CAPABILITY', 'HTML navigation from external resource origins is not permitted.');
        body = await rewriteHtml(text(result), result.url.href, session); type = 'text/html; charset=utf-8';
      } else if (/^text\/css\b/i.test(type)) {
        body = rewriteCss(text(result), result.url.href, session); type = 'text/css; charset=utf-8';
      } else if (/^(?:text|application)\/(?:javascript|ecmascript|x-javascript)\b/i.test(type)) {
        body = await rewriteJs(text(result), result.url.href, session); type = 'application/javascript; charset=utf-8';
      } else if (!/^(?:image\/|font\/|audio\/|video\/|text\/(?:plain|x-component|xml|vtt|csv)\b|application\/(?:json|[^;]+\+json|xml|[^;]+\+xml|octet-stream|wasm|vnd\.ms-fontobject|x-font-))/i.test(type)) {
        throw new ProxyError('UNSUPPORTED_CAPABILITY', 'This resource type is not supported in preview.');
      }
      const staticAsset = /^(?:text\/css|(?:text|application)\/(?:javascript|ecmascript)|image\/|font\/|application\/(?:wasm|vnd\.ms-fontobject|x-font-))/i.test(type);
      const upstreamCacheControl = result.headers['cache-control'] ?? '';
      const immutable = /(?:^|,)\s*immutable\b/i.test(upstreamCacheControl);
      // The preview URL embeds the session id, so reuse is bounded to this session
      // and a page navigation no longer re-downloads every stylesheet, script and image.
      const reusable = staticAsset && result.status === 200
        && !/(?:^|,)\s*(?:no-store|no-cache|private)\b/i.test(upstreamCacheControl);
      const declaredMaxAge = /(?:^|,)\s*max-age=(\d+)/i.exec(upstreamCacheControl)?.[1];
      const maxAge = reusable ? Math.max(0, Math.min(600, Math.floor((session.expiresAt - Date.now()) / 1000),
        declaredMaxAge === undefined ? 300 : Number(declaredMaxAge))) : 0;
      await sendPreviewBody(request, response, result.status, {
        ...securityHeaders, 'content-type': type,
        ...(maxAge > 0 ? { 'cache-control': `private, max-age=${maxAge}${immutable ? ', immutable' : ''}` } : {}),
      }, body);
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
      throw new ProxyError('LOCAL_GATEWAY_ONLY', 'Gateway only accepts requests from the application origin or allowed origins.', 403);
    }

    if (browserOrigin && !isOriginAllowed(browserOrigin)) {
      throw new ProxyError('INVALID_ORIGIN', 'Gateway only accepts requests from configured Proofly origins.', 403);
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
        throw new ProxyError('INVALID_ORIGIN', 'Invalid connection request.', 403);
      }
      if (Date.now() - creationWindow > 60_000) { creationWindow = Date.now(); creations = 0; }
      if (++creations > 600) throw new ProxyError('RATE_LIMITED', 'Too many preview sessions created. Please try again later.', 429);
      let raw = '';
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 8192) throw new ProxyError('INVALID_REQUEST', 'Request payload exceeds limit.', 413);
      }
      let input;
      try { input = JSON.parse(raw); } catch { throw new ProxyError('INVALID_REQUEST', 'Invalid request body.', 400); }
      if (!input || typeof input.websiteUrl !== 'string' || typeof input.projectId !== 'string' || input.projectId.length > 100) throw new ProxyError('INVALID_REQUEST', 'Missing project information.', 400);

      // Clean up expired sessions
      const now = Date.now();
      for (const [sId, s] of sessions.entries()) {
        if (s.expiresAt <= now) {
          sessions.delete(sId);
        }
      }

      // Allow multiple concurrent reviewers on the same project (keep up to 10 active sessions per project)
      const projectSessions = Array.from(sessions.entries()).filter(([, s]) => s.projectId === input.projectId);
      if (projectSessions.length >= 10) {
        projectSessions.sort((a, b) => a[1].expiresAt - b[1].expiresAt);
        for (let i = 0; i <= projectSessions.length - 10; i++) {
          sessions.delete(projectSessions[i][0]);
        }
      }

      // If still too many sessions, evict the oldest ones
      if (sessions.size >= 80) {
        const sorted = Array.from(sessions.entries()).sort((a, b) => a[1].expiresAt - b[1].expiresAt);
        for (let i = 0; i < sorted.length && sessions.size >= 60; i++) {
          sessions.delete(sorted[i][0]);
        }
      }
      const websiteUrl = publicUrl(input.websiteUrl);
      const declaredOrigin = parseOrigin(input.appOrigin);
      if (declaredOrigin && !isOriginAllowed(declaredOrigin)) {
        throw new ProxyError('INVALID_ORIGIN', 'Application origin is not in the allowed list.', 403);
      }
      const frontendOrigin = declaredOrigin ?? browserOrigin ?? appOrigin;
      const gatewayOrigin = publicOrigin ?? appOrigin;
      const ancestors = input.ancestorOrigins ?? [];
      if (!Array.isArray(ancestors) || ancestors.length > 16 || ancestors.some((origin) => !parseOrigin(origin))) {
        throw new ProxyError('INVALID_REQUEST', 'Invalid ancestor origins list for preview.', 400);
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
        lastActiveAt: Date.now(),
        requests: 0, window: Date.now(), active: 0, diagnostics: [],
      };
      sessions.set(id, session);
      const preparePromise = prepare(session);
      await Promise.race([preparePromise, new Promise((resolve) => setTimeout(resolve, 8000))]);
      sendApiJson(201, {
        id,
        status: session.status,
        error: session.error,
        expiresAt: session.expiresAt,
        ...(session.status === 'PREVIEW_AVAILABLE'
          ? { previewUrl: session.previewOrigin + session.entry, nonce: session.nonce }
          : {}),
      });
    } else {
      const id = new RegExp(`^${API}/([a-f0-9]{40})$`).exec(path)?.[1];
      const session = sessions.get(id);
      const sessionHost = session ? new URL(session.appOrigin).host : '';
      const hostMismatch = !session?.remote && !isSameOrLoopbackHost(sessionHost, host) && !isSameOrLoopbackHost(sessionHost, rawHost);
      if (!session || session.expiresAt <= Date.now()) {
        throw new ProxyError('PROXY_SESSION_EXPIRED', 'Preview session has expired. Please reconnect.', 410);
      }
      if (hostMismatch) throw new ProxyError('PROXY_ORIGIN_MISMATCH', 'Host does not match the preview session. Reopen the project from Proofly.', 403);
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
      if (request.method !== 'GET') throw new ProxyError('METHOD_NOT_ALLOWED', 'Method not allowed.', 405);
      session.lastActiveAt = Date.now();
      const debug = new URL(request.url, appOrigin).searchParams.get('debug') === '1';
      sendApiJson(200, { id, status: session.status, error: session.error, expiresAt: session.expiresAt,
        ...(debug ? { diagnostics: session.diagnostics.slice(-10) } : {}),
        ...(session.status === 'PREVIEW_AVAILABLE' ? { previewUrl: session.previewOrigin + session.entry, nonce: session.nonce } : {}),
      });
    }
  }

  async function handleCollabApi(request, response) {
    const rawHost = request.headers.host ?? '127.0.0.1';
    const url = new URL(request.url ?? '/', `http://${rawHost}`);
    const origin = request.headers.origin || '*';
    const corsHeaders = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type, Accept, Authorization',
      'cache-control': 'no-store',
    };

    if (request.method === 'OPTIONS') {
      response.writeHead(204, corsHeaders);
      response.end();
      return;
    }

    const match = /^\/api\/collab\/([a-zA-Z0-9_-]{1,100})(?:\/(stream))?$/.exec(url.pathname);
    if (!match) {
      response.writeHead(404, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'NOT_FOUND' }));
      return;
    }

    const projectId = match[1];
    const isStream = match[2] === 'stream';
    const room = getCollabRoom(projectId);

    const activeParticipants = () => {
      const now = Date.now();
      const byId = new Map();
      for (const [sid, entry] of room.participants.entries()) {
        if (now - entry.updatedAt > 90_000) {
          room.participants.delete(sid);
          continue;
        }
        if (entry.participant?.id) {
          byId.set(entry.participant.id, { ...entry.participant, online: true });
        }
      }
      return [...byId.values()];
    };

    const broadcastToRoom = (event, payload, excludeSessionId = null) => {
      const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
      for (const client of room.clients) {
        if (excludeSessionId && client.sessionId === excludeSessionId) continue;
        try {
          client.response.write(frame);
        } catch {
          room.clients.delete(client);
        }
      }
    };

    if (isStream && request.method === 'GET') {
      const sessionId = url.searchParams.get('sessionId') || randomBytes(8).toString('hex');
      response.writeHead(200, {
        ...corsHeaders,
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'connection': 'keep-alive',
        'x-accel-buffering': 'no',
      });
      response.flushHeaders?.();

      const client = { sessionId, response };
      room.clients.add(client);

      const initPayload = {
        batches: [...room.batches.values()],
        versionOps: [...room.versionOps.values()],
        snapshot: room.snapshot,
        participants: activeParticipants(),
      };
      response.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);

      const keepAlive = setInterval(() => {
        try {
          response.write(': keepalive\n\n');
        } catch {
          clearInterval(keepAlive);
          room.clients.delete(client);
        }
      }, 15_000);
      keepAlive.unref?.();

      request.on('close', () => {
        clearInterval(keepAlive);
        room.clients.delete(client);
        if (room.participants.delete(sessionId)) {
          broadcastToRoom('presence', { participants: activeParticipants() });
        }
      });
      return;
    }

    if (request.method === 'GET') {
      response.writeHead(200, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({
        batches: [...room.batches.values()],
        versionOps: [...room.versionOps.values()],
        snapshot: room.snapshot,
        participants: activeParticipants(),
      }));
      return;
    }

    if (request.method === 'POST') {
      let raw = '';
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 2_000_000) {
          response.writeHead(413, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
          response.end(JSON.stringify({ error: 'PAYLOAD_TOO_LARGE' }));
          return;
        }
      }
      let body;
      try { body = JSON.parse(raw); } catch {
        response.writeHead(400, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: 'INVALID_JSON' }));
        return;
      }

      const senderId = typeof body?.senderId === 'string' ? body.senderId : null;
      const type = body?.type;

      if (type === 'review_op' && body.batch && typeof body.batch.batchId === 'string') {
        room.batches.set(body.batch.batchId, body.batch);
        if (room.batches.size > 800) {
          const firstKey = room.batches.keys().next().value;
          if (firstKey) room.batches.delete(firstKey);
        }
        scheduleSaveCollabStore();
        broadcastToRoom('review_op', { senderId, batch: body.batch }, senderId);
      } else if (type === 'version_op' && body.op && typeof body.op.opId === 'string') {
        room.versionOps.set(body.op.opId, body.op);
        scheduleSaveCollabStore();
        broadcastToRoom('version_op', { senderId, op: body.op }, senderId);
      } else if (type === 'live_drag') {
        broadcastToRoom('live_drag', { senderId, drag: body.drag ?? null }, senderId);
      } else if (type === 'presence' && body.participant && senderId) {
        room.participants.set(senderId, { participant: body.participant, updatedAt: Date.now() });
        broadcastToRoom('presence', { participants: activeParticipants() });
      } else if (type === 'snapshot') {
        let changed = false;
        for (const key of ['issues', 'markups', 'textEdits', 'versions', 'pages', 'captures', 'events', 'members']) {
          if (Array.isArray(body[key]) && body[key].length > 0) {
            if (JSON.stringify(room.snapshot[key]) !== JSON.stringify(body[key])) {
              room.snapshot[key] = body[key];
              changed = true;
            }
          }
        }
        if (Array.isArray(body.batches)) {
          for (const b of body.batches) {
            if (b && b.batchId && !room.batches.has(b.batchId)) {
              room.batches.set(b.batchId, b);
              changed = true;
            }
          }
        }
        if (Array.isArray(body.versionOps)) {
          for (const op of body.versionOps) {
            if (op && op.opId && !room.versionOps.has(op.opId)) {
              room.versionOps.set(op.opId, op);
              changed = true;
            }
          }
        }
        if (changed) {
          scheduleSaveCollabStore();
          broadcastToRoom('snapshot', {
            senderId,
            batches: [...room.batches.values()],
            versionOps: [...room.versionOps.values()],
            snapshot: room.snapshot,
          }, senderId);
        }
      }

      response.writeHead(200, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ ok: true }));
      return;
    }

    response.writeHead(405, { ...corsHeaders, 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }));
  }

  function findActiveRemoteSession(request) {
    const now = Date.now();
    const refId = /\/__proofly__\/s\/([a-f0-9]{40})(?:\/|\?|$)/i.exec(request.headers.referer ?? '')?.[1];
    if (refId) {
      const refSession = sessions.get(refId);
      if (refSession && refSession.remote && refSession.status === 'PREVIEW_AVAILABLE' && refSession.expiresAt > now) {
        return refSession;
      }
    }
    let latest = null;
    for (const s of sessions.values()) {
      if (s.remote && s.status === 'PREVIEW_AVAILABLE' && s.expiresAt > now) {
        if (!latest || (s.lastActiveAt ?? 0) > (latest.lastActiveAt ?? 0)) {
          latest = s;
        }
      }
    }
    return latest;
  }

  function recoverOrphanPreview(request, response) {
    const reqUrl = request.url ?? '/';
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method ?? '')) return false;
    const session = findActiveRemoteSession(request);
    if (!session) return false;
    const cleanTarget = reqUrl.startsWith('/') ? reqUrl : '/' + reqUrl;
    response.writeHead(302, {
      location: session.previewOrigin + cleanTarget,
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'referrer-policy': 'no-referrer',
    });
    response.end();
    return true;
  }

  return {
    recoverOrphanPreview,
    middleware(request, response, next) {
      if (request.url?.startsWith('/__proofly__/s/')) {
        void servePreview(request, response).catch((error) => previewFailure(request, response, error));
        return;
      }
      if (request.url?.startsWith(COLLAB_API)) {
        void handleCollabApi(request, response).catch((error) => {
          const failure = safeError(error);
          if (!response.headersSent) json(response, failure.status, { error: failure.code, message: failure.message });
        });
        return;
      }
      if (!request.url?.startsWith(API)) {
        const refId = /\/__proofly__\/s\/([a-f0-9]{40})(?:\/|\?|$)/i.exec(request.headers.referer ?? '')?.[1];
        if (refId && !/^\/(?:@|src\/|node_modules\/|assets\/|healthz\b)/.test(request.url ?? '')) {
          if (recoverOrphanPreview(request, response)) return;
        }
        return next();
      }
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
