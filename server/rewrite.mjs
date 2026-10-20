import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, parseFragment, serialize } from 'parse5';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';
import parseSrcset from 'parse-srcset';
import { init, parse as parseModule } from 'es-module-lexer/minimal';
import { previewBridge } from './bridge.mjs?v=11';
import { publicUrl, ProxyError } from './policy.mjs';

const bridgeFilePath = fileURLToPath(new URL('./bridge.mjs', import.meta.url));
let cachedBridgeSource = previewBridge.toString();
let cachedBridgeMtime = 0;

function getBridgeSource() {
  try {
    const stat = fs.statSync(bridgeFilePath);
    if (stat.mtimeMs !== cachedBridgeMtime) {
      const raw = fs.readFileSync(bridgeFilePath, 'utf8');
      const idx = raw.indexOf('export function previewBridge');
      if (idx >= 0) {
        cachedBridgeSource = raw.slice(idx).replace(/^export\s+/, '').trim();
        cachedBridgeMtime = stat.mtimeMs;
      }
    }
  } catch {}
  return cachedBridgeSource;
}

export const RESOURCE_PREFIX = '/__proofly__/resource/';
const blocked = 'about:blank#proofly-blocked';
const attribute = (node, name) => node.attrs?.find((item) => item.name === name)?.value;
const set = (node, name, value) => {
  const item = node.attrs.find((item) => item.name === name);
  if (item) item.value = value; else node.attrs.push({ name, value });
};
function visit(node, callback) {
  callback(node);
  for (const child of node.childNodes ?? []) visit(child, callback);
  if (node.content) visit(node.content, callback);
}

export function mapUrl(value, base, session, { navigation = false, discover = false } = {}) {
  if (!value || value.startsWith('#') || /^(?:data:|blob:)/i.test(value)) return value;
  try {
    const url = new URL(value, base);
    if (url.protocol === 'http:') url.protocol = 'https:';
    publicUrl(url.href);
    if (url.origin === session.origin) return session.previewOrigin + url.pathname + url.search + url.hash;
    if (navigation) return blocked;
    let id = session.resources.get(url.origin);
    if (!id && discover && session.resources.size < 32) {
      id = String(session.resources.size + 1);
      session.resources.set(url.origin, id);
    }
    return id ? session.previewOrigin + RESOURCE_PREFIX + id + url.pathname + url.search + url.hash : blocked;
  } catch { return blocked; }
}

function rewriteValue(value, base, session) {
  const ast = valueParser(value);
  ast.walk((node) => {
    if (node.type === 'function' && node.value.toLowerCase() === 'url') {
      const raw = valueParser.stringify(node.nodes).trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
      node.nodes = [{ type: 'string', quote: '"', value: mapUrl(raw, base, session, { discover: true }) }];
      return false;
    }
  });
  return ast.toString();
}

export function rewriteCss(source, base, session) {
  try {
    const root = postcss.parse(source);
    root.walkDecls((declaration) => { declaration.value = rewriteValue(declaration.value, base, session); });
    root.walkAtRules((rule) => {
      rule.params = rewriteValue(rule.params, base, session);
      if (rule.name.toLowerCase() === 'import') {
        const ast = valueParser(rule.params);
        const first = ast.nodes.find((node) => node.type !== 'space' && node.type !== 'comment');
        if (first?.type === 'string') first.value = mapUrl(first.value, base, session, { discover: true });
        rule.params = ast.toString();
      }
    });
    return root.toString();
  } catch { return source; }
}

export async function rewriteJs(source, base, session) {
  await init();
  try {
    const [imports] = parseModule(source);
    const replacements = [];
    for (const item of imports) {
      if (!item.n || !/^(?:https?:|\/|\.\/|\.\.\/)/i.test(item.n)) continue;
      const next = mapUrl(item.n, base, session, { discover: true });
      replacements.push({ start: item.s, end: item.e, value: item.d >= 0 ? JSON.stringify(next) : next });
    }
    for (const item of replacements.sort((a, b) => b.start - a.start)) source = source.slice(0, item.start) + item.value + source.slice(item.end);
    return source;
  } catch { return source; }
}

export async function rewriteHtml(source, documentUrl, session) {
  const document = parse(source);
  let base = documentUrl;
  let head;
  visit(document, (node) => {
    if (node.tagName === 'head') head = node;
    if (node.tagName === 'base' && attribute(node, 'href')) {
      try { base = new URL(attribute(node, 'href'), documentUrl).href; } catch { /* Use document URL. */ }
    }
  });
  const scripts = [];
  visit(document, (node) => {
    if (!node.tagName) return;
    if (node.tagName === 'base' || node.tagName === 'meta' && ['content-security-policy', 'refresh', 'set-cookie'].includes((attribute(node, 'http-equiv') ?? '').toLowerCase())) {
      node.attrs = []; node.tagName = 'meta'; return;
    }
    // These policies are replaced by the gateway's constrained preview CSP.
    node.attrs = node.attrs.filter((item) => !['integrity', 'crossorigin', 'nonce', 'ping', 'download', 'target', 'srcdoc'].includes(item.name));
    if (node.tagName === 'iframe' || node.tagName === 'object' || node.tagName === 'embed') {
      node.attrs = []; node.tagName = 'span'; node.childNodes = []; return;
    }
    if (node.tagName === 'input' && ['password', 'file'].includes(attribute(node, 'type'))) set(node, 'disabled', '');
    if (node.tagName === 'form') { set(node, 'action', blocked); set(node, 'onsubmit', 'return false'); }
    if (node.tagName === 'meta' && attribute(node, 'charset')) set(node, 'charset', 'utf-8');
    for (const item of node.attrs) {
      if (['src', 'href', 'poster', 'background', 'xlink:href'].includes(item.name)) {
        const navigation = node.tagName === 'a' || node.tagName === 'area';
        item.value = mapUrl(item.value, base, session, { navigation, discover: !navigation });
        if (navigation && item.value === blocked) set(node, 'data-proofly-blocked', '');
      } else if (['srcset', 'imagesrcset'].includes(item.name)) {
        item.value = parseSrcset(item.value).map((entry) => `${mapUrl(entry.url, base, session, { discover: true })}${entry.w ? ` ${entry.w}w` : entry.d ? ` ${entry.d}x` : ''}`).join(', ');
      } else if (item.name === 'style') {
        item.value = rewriteValue(item.value, base, session);
      }
    }
    if (node.tagName === 'style') for (const child of node.childNodes ?? []) if (child.nodeName === '#text') child.value = rewriteCss(child.value, base, session);
    if (node.tagName === 'script' && !attribute(node, 'src')) {
      const type = attribute(node, 'type') ?? '';
      if (!type || /^(?:module|text\/javascript|application\/javascript)$/.test(type)) {
        for (const child of node.childNodes ?? []) if (child.nodeName === '#text') scripts.push(child);
      } else if (type === 'importmap') {
        for (const child of node.childNodes ?? []) if (child.nodeName === '#text') {
          try {
            const map = JSON.parse(child.value);
            if (map.imports) for (const key of Object.keys(map.imports)) map.imports[key] = mapUrl(map.imports[key], base, session, { discover: true });
            if (map.scopes) map.scopes = Object.fromEntries(Object.entries(map.scopes).map(([key, entries]) => [mapUrl(key, base, session, { discover: true }), Object.fromEntries(Object.entries(entries).map(([specifier, target]) => [specifier, mapUrl(target, base, session, { discover: true })]))]));
            child.value = JSON.stringify(map).replace(/</g, '\\u003c');
          } catch { throw new ProxyError('REWRITE_UNSUPPORTED', 'Website import map is invalid.'); }
        }
      }
    }
  });
  for (const child of scripts) child.value = await rewriteJs(child.value, base, session);
  const config = JSON.stringify({
    sessionId: session.id, nonce: session.nonce, appOrigin: session.appOrigin,
    previewBase: session.previewOrigin, upstreamOrigin: session.origin,
    documentUrl, resources: Object.fromEntries(session.resources),
  }).replace(/</g, '\\u003c');
  const bridge = parseFragment(`<script>(${getBridgeSource()})(${config});</script>`).childNodes[0];
  bridge.parentNode = head;
  head.childNodes.unshift(bridge);
  return serialize(document);
}
