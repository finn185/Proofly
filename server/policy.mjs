import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isPublicAddress } from './ip.mjs';

export class ProxyError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function publicUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new ProxyError('INVALID_WEBSITE_URL', 'Invalid website URL.'); }
  const host = url.hostname;
  if (url.protocol !== 'https:' || url.username || url.password || url.port || value.length > 4096
    || isIP(host) || host.includes(':') || !host.includes('.') || host.endsWith('.')
    || !/^[a-z0-9.-]+$/i.test(host) || host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
    || /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|home|lan)$/.test(host)) {
    throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'Only public HTTPS websites without raw IPs, custom ports, or credentials are supported.');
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
    if (signal.aborted) throw new ProxyError('UPSTREAM_TIMEOUT', 'The website took too long to respond. Please try again.', 504);
    if ((process.versions?.webcontainer || process.env?.BOLT || process.env?.STACKBLITZ)
      && ['ENOTFOUND', 'EAI_AGAIN', 'ERR_METHOD_NOT_IMPLEMENTED'].includes(err?.code)) {
      return null;
    }
    throw new ProxyError('UPSTREAM_ERROR', 'Could not resolve the website address. Please try again.', 502);
  }
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new ProxyError('PROXY_DESTINATION_BLOCKED', 'The website or resource resolved to an unsupported network address.');
  }
  const chosen = addresses.find(({ family }) => family === 4) ?? addresses[0];
  dnsCache.set(hostname, { address: chosen, expiresAt: Date.now() + DNS_CACHE_TTL });
  return chosen;
}

export function safeError(error) {
  return error instanceof ProxyError ? error : new ProxyError('UPSTREAM_ERROR', 'Could not load the website through the gateway. Please try again.', 502);
}
