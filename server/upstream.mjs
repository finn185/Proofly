import https from 'node:https';
import { Transform } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { publicAddress, publicUrl, ProxyError } from './policy.mjs';

const MAX_BYTES = 12 * 1024 * 1024;
let active = 0;
const keepAliveAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 64,
  maxFreeSockets: 16,
  timeout: 30_000,
});

// DNS is validated for every hop, then the TLS connection is pinned to that IP.
// No incoming cookie, authorization, Origin, Referer or arbitrary headers are forwarded.
export function fetchPublic(input, options = {}) {
  return requestPublic(input, options, false);
}

// Resolves as soon as the response headers are known. `result.stream` is a
// decoded Readable (size-limited) that must be consumed or destroyed; when the
// platform fell back to fetch(), `result.body` is returned instead. Streaming
// lets slow server-rendered pages (which hold the connection open for many
// seconds while they stream) be shown progressively rather than after the last byte.
export function openPublic(input, options = {}) {
  return requestPublic(input, options, true);
}

async function requestPublic(input, { method = 'GET', allowRedirect = () => false, timeoutMs } = {}, wantStream) {
  if (++active > 128) { active--; throw new ProxyError('RATE_LIMITED', 'Gateway is busy. Please try again.', 429); }
  const signal = AbortSignal.timeout(timeoutMs ?? (wantStream ? 60_000 : 20_000));
  let streaming = false;
  try {
    let url = publicUrl(input);
    for (let hop = 0; hop < 6; hop++) {
      const address = await publicAddress(url.hostname, signal);
      let response;
      try {
        response = await new Promise((resolve, reject) => {
          const reqOptions = {
            method, signal, agent: keepAliveAgent,
            servername: url.hostname,
            headers: {
              'user-agent': 'Mozilla/5.0 (compatible; ProoflyPreview/0.1)',
              accept: '*/*', 'accept-encoding': 'gzip, deflate, br',
            },
          };
          if (address) {
            reqOptions.lookup = (_hostname, options, callback) => callback(null, options.all ? [address] : address.address, address.family);
          }
          const request = https.request(url, reqOptions, resolve);
          request.on('error', reject);
          request.end();
        });
      } catch (err) {
        // Only WebContainers without native DNS support use browser-backed fetch.
        // A real Node server must keep its DNS-pinned connection and TLS checks.
        if (!address && typeof globalThis.fetch === 'function') {
          const res = await globalThis.fetch(url.href, {
            method, signal, redirect: 'manual',
            headers: {
              'user-agent': 'Mozilla/5.0 (compatible; ProoflyPreview/0.1)',
              accept: '*/*',
            },
          });
          const headers = {};
          res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
          const body = Buffer.from(await res.arrayBuffer());
          response = { statusCode: res.status, headers, body, isFetch: true };
        } else {
          throw err;
        }
      }
      const status = response.statusCode ?? 502;
      if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
        if (!response.isFetch) response.destroy();
        const next = publicUrl(new URL(response.headers.location, url).href);
        if (next.origin !== url.origin && !allowRedirect(next, url)) {
          throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Website redirected outside the allowed origin.');
        }
        url = next;
        continue;
      }
      if (method === 'HEAD' || status === 204 || status === 304) {
        if (!response.isFetch) response.destroy();
        return { url, status, headers: response.headers, body: Buffer.alloc(0) };
      }
      if (response.isFetch) {
        if (response.body.length > MAX_BYTES) throw new ProxyError('RESPONSE_TOO_LARGE', 'Resource exceeds the 12 MB limit.');
        return { url, status, headers: response.headers, body: response.body };
      }
      const declared = Number(response.headers['content-length'] ?? 0);
      if (declared > MAX_BYTES) { response.destroy(); throw new ProxyError('RESPONSE_TOO_LARGE', 'Resource exceeds the 12 MB limit.'); }
      const encoding = response.headers['content-encoding'];
      const decoder = encoding === 'gzip' ? createGunzip() : encoding === 'br' ? createBrotliDecompress() : encoding === 'deflate' ? createInflate() : null;
      if (encoding && encoding !== 'identity' && !decoder) {
        response.destroy(); throw new ProxyError('REWRITE_UNSUPPORTED', 'Website uses an unsupported compression encoding.');
      }
      let wireBytes = 0;
      response.on('data', (chunk) => { wireBytes += chunk.length; if (wireBytes > MAX_BYTES) response.destroy(new Error('size')); });
      if (decoder) response.on('error', (error) => decoder.destroy(error));
      const stream = decoder ? response.pipe(decoder) : response;
      const isHtml = /^text\/html\b/i.test(response.headers['content-type'] ?? '');
      let decodedBytes = 0;
      let tail = '';
      let sawLandmark = false;
      let sawNextFlight = false;
      let sawSuspenseRC = false;
      let idleTimer = null;
      const clearIdle = () => { if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; } };
      const limited = new Transform({
        transform(chunk, _encoding, callback) {
          clearIdle();
          decodedBytes += chunk.length;
          if (decodedBytes > MAX_BYTES) {
            callback(new ProxyError('RESPONSE_TOO_LARGE', 'Decompressed content exceeds the 12 MB limit.'));
            return;
          }
          if (isHtml) {
            tail = (tail + chunk.toString('utf8')).slice(-8192);
            if (!sawLandmark && /<\/(?:footer|main|html)\s*>/i.test(tail)) sawLandmark = true;
            if (!sawNextFlight && decodedBytes >= 24576 && tail.includes('\\"children\\"')) sawNextFlight = true;
            if (sawNextFlight && !sawSuspenseRC && tail.includes('<script>$RC("B:')) sawSuspenseRC = true;
            const finishEarly = () => {
              idleTimer = null;
              if (!limited.writableEnded) limited.end();
              if (!response.destroyed) response.destroy();
            };
            if (
              decodedBytes >= 8192 &&
              sawLandmark &&
              sawSuspenseRC &&
              />\s*$/.test(tail) &&
              !/<(?:script|style)\b(?![^>]*\/>)[^>]*>(?:(?!<\/(?:script|style)>)[\s\S])*$/i.test(tail)
            ) {
              // Streaming SSR sites (e.g. Saleor Storefront) flush the shell + $RC()
              // hydration scripts within ~1.3s and then hold the HTTP socket silent for
              // 14s on a dead Suspense boundary before closing with 0 extra bytes.
              idleTimer = setTimeout(finishEarly, 1000);
              idleTimer.unref?.();
            }
          }
          callback(null, chunk);
        },
        flush(callback) {
          clearIdle();
          callback();
        },
      });
      stream.on('error', (error) => { clearIdle(); limited.destroy(error); });
      stream.pipe(limited);
      limited.once('close', () => {
        clearIdle();
        if (!response.complete) response.destroy();
        if (decoder) decoder.destroy();
        if (streaming) active--;
      });
      if (wantStream) {
        streaming = true;
        return { url, status, headers: response.headers, stream: limited };
      }
      const chunks = [];
      try {
        for await (const chunk of limited) {
          chunks.push(chunk);
        }
      } finally {
        clearIdle();
        if (!response.complete) response.destroy();
      }
      return { url, status, headers: response.headers, body: Buffer.concat(chunks) };
    }
    throw new ProxyError('REWRITE_UNSUPPORTED', 'Website redirected too many times.');
  } catch (error) {
    if (signal.aborted) throw new ProxyError('UPSTREAM_TIMEOUT', 'The website took too long to respond. Please try again.', 504);
    throw error;
  } finally { if (!streaming) active--; }
}
