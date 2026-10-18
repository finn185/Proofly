// IP literal classification for the preview gateway.
//
// Only node:net is used on purpose: the gateway is loaded while Vite resolves
// its config, so every third-party package here becomes a hard requirement for
// `vite build` and `vite dev`. Hosted sandboxes (Bolt.new, StackBlitz) can boot
// the project before `npm install` completes, and a missing package there used
// to abort the whole build.

import { isIP } from 'node:net';

// [network, prefix length] pairs that must never be reachable through the proxy.
const BLOCKED_IPV4 = [
  [0x00000000, 8], // 0.0.0.0/8       unspecified / "this network"
  [0x0a000000, 8], // 10.0.0.0/8      private
  [0x64400000, 10], // 100.64.0.0/10   carrier-grade NAT
  [0x7f000000, 8], // 127.0.0.0/8     loopback
  [0xa9fe0000, 16], // 169.254.0.0/16  link-local
  [0xac100000, 12], // 172.16.0.0/12   private
  [0xc0000000, 24], // 192.0.0.0/24    IETF protocol assignments
  [0xc0000200, 24], // 192.0.2.0/24    documentation
  [0xc0586300, 24], // 192.88.99.0/24  6to4 relay anycast
  [0xc0a80000, 16], // 192.168.0.0/16  private
  [0xc6120000, 15], // 198.18.0.0/15   benchmarking
  [0xc6336400, 24], // 198.51.100.0/24 documentation
  [0xcb007100, 24], // 203.0.113.0/24  documentation
  [0xe0000000, 4], // 224.0.0.0/4     multicast
  [0xf0000000, 4], // 240.0.0.0/4     reserved + broadcast
];

const IPV4_MAPPED_PREFIX = [0, 0, 0, 0, 0, 0xffff, 0, 0];
const IPV6_GLOBAL_UNICAST = [0x2000, 0, 0, 0, 0, 0, 0, 0];

// Everything outside 2000::/3 (loopback, ULA, link-local, multicast, ...) is
// rejected first, so this list only covers special blocks inside global unicast.
const BLOCKED_IPV6 = [
  [[0x2001, 0, 0, 0, 0, 0, 0, 0], 32], // 2001::/32        Teredo
  [[0x2001, 0x0002, 0, 0, 0, 0, 0, 0], 48], // 2001:2::/48      benchmarking
  [[0x2001, 0x0010, 0, 0, 0, 0, 0, 0], 28], // 2001:10::/28     ORCHID
  [[0x2001, 0x0020, 0, 0, 0, 0, 0, 0], 28], // 2001:20::/28     ORCHIDv2
  [[0x2001, 0x0db8, 0, 0, 0, 0, 0, 0], 32], // 2001:db8::/32    documentation
  [[0x2002, 0, 0, 0, 0, 0, 0, 0], 16], // 2002::/16        6to4
  [[0x3fff, 0, 0, 0, 0, 0, 0, 0], 20], // 3fff::/20        documentation
];

function parseIPv4(value) {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    result = result * 256 + octet;
  }
  return result;
}

function toGroups(segment, allowIPv4) {
  if (segment === '') return [];
  const parts = segment.split(':');
  const groups = [];
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (allowIPv4 && index === parts.length - 1 && part.includes('.')) {
      const address = parseIPv4(part);
      if (address === null) return null;
      groups.push(Math.floor(address / 0x10000), address % 0x10000);
      continue;
    }
    if (!/^[0-9a-f]{1,4}$/i.test(part)) return null;
    groups.push(parseInt(part, 16));
  }
  return groups;
}

function parseIPv6(value) {
  const address = value.split('%')[0];
  if (!address || !/^[0-9a-f:.]+$/i.test(address)) return null;
  const [head, tail, ...rest] = address.split('::');
  if (rest.length) return null;
  const groups = toGroups(head, tail === undefined);
  if (!groups) return null;
  if (tail === undefined) return groups.length === 8 ? groups : null;
  const tailGroups = toGroups(tail, true);
  if (!tailGroups) return null;
  const fill = 8 - groups.length - tailGroups.length;
  if (fill < 1) return null;
  return [...groups, ...new Array(fill).fill(0), ...tailGroups];
}

function inRange(groups, network, prefix) {
  for (let index = 0; index < 8; index++) {
    const bits = Math.min(16, Math.max(0, prefix - index * 16));
    if (bits === 0) return true;
    const mask = bits === 16 ? 0xffff : (0xffff << (16 - bits)) & 0xffff;
    if ((groups[index] & mask) !== (network[index] & mask)) return false;
  }
  return true;
}

function isPublicIPv4(address) {
  if (address === null) return false;
  for (const [network, prefix] of BLOCKED_IPV4) {
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    if (((address & mask) >>> 0) === ((network & mask) >>> 0)) return false;
  }
  return true;
}

function isPublicIPv6(value) {
  const groups = parseIPv6(value);
  if (!groups) return false;
  if (inRange(groups, IPV4_MAPPED_PREFIX, 96)) {
    return isPublicIPv4(((groups[6] << 16) | groups[7]) >>> 0);
  }
  // Outside 2000::/3 there is no globally routable unicast space: this rejects
  // ::, ::1, 64:ff9b::/96 (NAT64), 100::/64, fc00::/7 (ULA), fe80::/10
  // (link-local) and ff00::/8 (multicast) in one step.
  if (!inRange(groups, IPV6_GLOBAL_UNICAST, 3)) return false;
  for (const [network, prefix] of BLOCKED_IPV6) {
    if (inRange(groups, network, prefix)) return false;
  }
  return true;
}

// True only for addresses that are globally routable unicast.
export function isPublicAddress(value) {
  const version = isIP(value);
  if (version === 4) return isPublicIPv4(parseIPv4(value));
  if (version === 6) return isPublicIPv6(value);
  return false;
}
