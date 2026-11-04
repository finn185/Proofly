import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { createGateway } from './gateway.mjs';
import { startVersionWorker } from './version-worker.mjs';

const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
const configuredOrigin = process.env.PROOFLY_PUBLIC_ORIGIN
  || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : undefined)
  || (process.env.RAILWAY_STATIC_URL ? `https://${process.env.RAILWAY_STATIC_URL}` : undefined);
const publicUrl = new URL(configuredOrigin ?? `http://127.0.0.1:${port}`);
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(publicUrl.hostname);
if (!['http:', 'https:'].includes(publicUrl.protocol) || publicUrl.username || publicUrl.password
  || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash || !local && publicUrl.protocol !== 'https:') {
  throw new Error('PROOFLY_PUBLIC_ORIGIN must be an HTTPS origin, for example https://proofly.your-domain.com.');
}
const publicOrigin = publicUrl.origin;

let dist = null;
try {
  const resolved = await realpath(fileURLToPath(new URL('../dist/', import.meta.url)));
  await stat(path.join(resolved, 'index.html'));
  dist = resolved;
} catch {
  dist = null;
}

const gateway = await createGateway({ publicOrigin, listenLocally: false });
const versionWorker = startVersionWorker();
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};
const sendJson = (response, status, data) => {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'access-control-allow-origin': '*',
  });
  response.end(JSON.stringify(data));
};
const withinDist = value => Boolean(dist && (value === dist || value.startsWith(dist + path.sep)));

async function serveApp(request, response) {
  const url = new URL(request.url, publicOrigin);
  if (url.pathname === '/healthz' && ['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    });
    response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, gateway: 'proofly-preview-v1', mode: dist ? 'fullstack' : 'gateway-api' }));
    return;
  }
  // Unknown API routes must never fall through to the SPA's HTTP 200 HTML.
  if (/^\/(?:api|__proofly__)(?:\/|$)/.test(url.pathname)) {
    sendJson(response, 404, { error: 'NOT_FOUND', message: 'Gateway route not found.' }); return;
  }
  if (!dist) {
    if (url.pathname === '/' && ['GET', 'HEAD'].includes(request.method)) {
      sendJson(response, 200, { ok: true, service: 'Proofly Gateway Service', status: 'ready', gateway: 'proofly-preview-v1' });
      return;
    }
    if (gateway.recoverOrphanPreview?.(request, response)) {
      return;
    }
    sendJson(response, 404, { error: 'NOT_FOUND', message: 'Frontend is hosted separately (e.g. Cloudflare Pages).' });
    return;
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('allow', 'GET, HEAD');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' }); return;
  }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { sendJson(response, 400, { error: 'INVALID_PATH' }); return; }
  if (pathname.includes('\0') || pathname.includes('\\')) {
    sendJson(response, 400, { error: 'INVALID_PATH' }); return;
  }
  let file = path.resolve(dist, '.' + pathname);
  if (!withinDist(file)) { sendJson(response, 403, { error: 'INVALID_PATH' }); return; }
  let info = await stat(file).catch(() => null);
  if (info?.isDirectory()) {
    file = path.join(file, 'index.html');
    info = await stat(file).catch(() => null);
  }
  if (!info?.isFile()) {
    if (!path.extname(pathname) && (/\btext\/html\b/i.test(request.headers.accept ?? '') || request.headers.accept === '*/*' || !request.headers.accept)) {
      file = path.join(dist, 'index.html');
      info = await stat(file);
    } else { sendJson(response, 404, { error: 'NOT_FOUND' }); return; }
  }
  file = await realpath(file);
  if (!withinDist(file)) { sendJson(response, 403, { error: 'INVALID_PATH' }); return; }
  const extension = path.extname(file).toLowerCase();
  const isHashedBuildAsset = path.dirname(file) === path.join(dist, 'assets');
  response.writeHead(200, {
    'content-type': mimeTypes[extension] ?? 'application/octet-stream', 'content-length': info.size,
    'cache-control': isHashedBuildAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
  });
  if (request.method === 'HEAD') response.end();
  else await pipeline(createReadStream(file), response);
}

const server = createServer((request, response) => {
  gateway.middleware(request, response, () => {
    void serveApp(request, response).catch(error => {
      console.error('[proofly] application request failed:', error.message);
      if (!response.headersSent) sendJson(response, 500, { error: 'SERVER_ERROR' });
      else response.destroy();
    });
  });
});
server.requestTimeout = 30_000;
server.headersTimeout = 10_000;
server.on('upgrade', (_request, socket) => socket.destroy());
server.once('error', error => { console.error('[proofly]', error.message); gateway.close(); process.exitCode = 1; });
server.listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.info(`[proofly] app and gateway listening on port ${port}; public origin ${publicOrigin}`);
});
let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => {
  if (stopping) return;
  stopping = true;
  versionWorker.close();
  server.close(() => { gateway.close(); process.exitCode = 0; });
  setTimeout(() => { server.closeAllConnections(); gateway.close(); }, 10_000).unref();
});
