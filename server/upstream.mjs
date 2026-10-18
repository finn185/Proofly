import https from 'node:https';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { publicAddress, publicUrl, ProxyError } from './policy.mjs';

const MAX_BYTES = 12 * 1024 * 1024;
let active = 0;

// DNS is validated for every hop, then the TLS connection is pinned to that IP.
// No incoming cookie, authorization, Origin, Referer or arbitrary headers are forwarded.
export async function fetchPublic(input, { method = 'GET', allowRedirect = () => false } = {}) {
  if (++active > 64) { active--; throw new ProxyError('RATE_LIMITED', 'Gateway đang bận. Vui lòng thử lại.', 429); }
  const signal = AbortSignal.timeout(20_000);
  try {
    let url = publicUrl(input);
    for (let hop = 0; hop < 6; hop++) {
      const address = await publicAddress(url.hostname, signal);
      let response;
      try {
        response = await new Promise((resolve, reject) => {
          const reqOptions = {
            method, signal, agent: false,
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
          throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Website chuyển hướng ra ngoài phạm vi được phép.');
        }
        url = next;
        continue;
      }
      if (method === 'HEAD' || status === 204 || status === 304) {
        if (!response.isFetch) response.destroy();
        return { url, status, headers: response.headers, body: Buffer.alloc(0) };
      }
      if (response.isFetch) {
        if (response.body.length > MAX_BYTES) throw new ProxyError('RESPONSE_TOO_LARGE', 'Tài nguyên vượt giới hạn 12 MB.');
        return { url, status, headers: response.headers, body: response.body };
      }
      const declared = Number(response.headers['content-length'] ?? 0);
      if (declared > MAX_BYTES) { response.destroy(); throw new ProxyError('RESPONSE_TOO_LARGE', 'Tài nguyên vượt giới hạn 12 MB.'); }
      const encoding = response.headers['content-encoding'];
      const decoder = encoding === 'gzip' ? createGunzip() : encoding === 'br' ? createBrotliDecompress() : encoding === 'deflate' ? createInflate() : null;
      if (encoding && encoding !== 'identity' && !decoder) {
        response.destroy(); throw new ProxyError('REWRITE_UNSUPPORTED', 'Website dùng kiểu nén chưa hỗ trợ.');
      }
      let wireBytes = 0;
      response.on('data', (chunk) => { wireBytes += chunk.length; if (wireBytes > MAX_BYTES) response.destroy(new Error('size')); });
      if (decoder) response.on('error', (error) => decoder.destroy(error));
      const stream = decoder ? response.pipe(decoder) : response;
      const chunks = []; let size = 0;
      try {
        for await (const chunk of stream) {
          size += chunk.length;
          if (size > MAX_BYTES) { response.destroy(); stream.destroy(); throw new ProxyError('RESPONSE_TOO_LARGE', 'Nội dung giải nén vượt giới hạn 12 MB.'); }
          chunks.push(chunk);
        }
      } finally { response.destroy(); }
      return { url, status, headers: response.headers, body: Buffer.concat(chunks) };
    }
    throw new ProxyError('REWRITE_UNSUPPORTED', 'Website chuyển hướng quá nhiều lần.');
  } catch (error) {
    if (signal.aborted) throw new ProxyError('UPSTREAM_TIMEOUT', 'Website phản hồi quá chậm. Vui lòng thử lại.', 504);
    throw error;
  } finally { active--; }
}
