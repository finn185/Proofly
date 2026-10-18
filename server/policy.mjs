import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

export class ProxyError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function publicUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new ProxyError('INVALID_WEBSITE_URL', 'Địa chỉ website không hợp lệ.'); }
  const host = url.hostname;
  if (url.protocol !== 'https:' || url.username || url.password || url.port || value.length > 4096
    || isIP(host) || host.includes(':') || !host.includes('.') || host.endsWith('.')
    || !/^[a-z0-9.-]+$/i.test(host) || host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
    || /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|home|lan)$/.test(host)) {
    throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Chỉ hỗ trợ website HTTPS công khai, không dùng IP, cổng riêng hoặc thông tin đăng nhập.');
  }
  return url;
}

const dnsCache = new Map();
const DNS_CACHE_TTL = 60_000;

export async function publicAddress(hostname, signal) {
  const cached = dnsCache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.address;
  }
  let addresses;
  try {
    addresses = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise((_, reject) => {
        if (signal.aborted) reject(signal.reason);
        else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      }),
    ]);
  } catch (err) {
    if (signal.aborted) throw new ProxyError('UPSTREAM_TIMEOUT', 'Website phản hồi quá chậm. Vui lòng thử lại.', 504);
    if (process.versions?.webcontainer || process.env?.BOLT || process.env?.STACKBLITZ || err?.code === 'ENOTFOUND' || err?.code === 'EAI_AGAIN' || err?.code === 'ERR_METHOD_NOT_IMPLEMENTED') {
      return null;
    }
    throw new ProxyError('UPSTREAM_ERROR', 'Không phân giải được địa chỉ website. Vui lòng thử lại.', 502);
  }
  if (!addresses.length || addresses.some(({ address }) => ipaddr.process(address).range() !== 'unicast')) {
    throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Website hoặc tài nguyên chuyển tới địa chỉ mạng không được hỗ trợ.');
  }
  const chosen = addresses.find(({ family }) => family === 4) ?? addresses[0];
  dnsCache.set(hostname, { address: chosen, expiresAt: Date.now() + DNS_CACHE_TTL });
  return chosen;
}

export function safeError(error) {
  return error instanceof ProxyError ? error : new ProxyError('UPSTREAM_ERROR', 'Không tải được website qua gateway. Vui lòng thử lại.', 502);
}
