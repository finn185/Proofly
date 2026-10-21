import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RewritingStream } from 'parse5-html-rewriting-stream';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';
import parseSrcset from 'parse-srcset';
import { init, parse as parseModule } from 'es-module-lexer/minimal';
import { previewBridge } from './bridge.mjs?v=15';
import { publicUrl, ProxyError } from './policy.mjs';

const bridgeFilePath = fileURLToPath(new URL('./bridge.mjs', import.meta.url));
let cachedBridgeSource = previewBridge.toString();
let cachedBridgeMtime = 0;

export function getBridgeMtime() {
  try {
    return fs.statSync(bridgeFilePath).mtimeMs;
  } catch {
    return cachedBridgeMtime;
  }
}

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
const set = (node, name, value) => {
  const item = node.attrs.find((item) => item.name === name);
  if (item) item.value = value; else node.attrs.push({ name, value });
};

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

await init();

function rewriteJsSync(source, base, session) {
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

export async function rewriteJs(source, base, session) {
  return rewriteJsSync(source, base, session);
}

function rewriteImportMap(source, base, session) {
  try {
    const map = JSON.parse(source);
    if (map.imports) for (const key of Object.keys(map.imports)) map.imports[key] = mapUrl(map.imports[key], base, session, { discover: true });
    if (map.scopes) map.scopes = Object.fromEntries(Object.entries(map.scopes).map(([key, entries]) => [mapUrl(key, base, session, { discover: true }), Object.fromEntries(Object.entries(entries).map(([specifier, target]) => [specifier, mapUrl(target, base, session, { discover: true })]))]));
    return JSON.stringify(map).replace(/</g, '\\u003c');
  } catch { throw new ProxyError('REWRITE_UNSUPPORTED', 'Website import map is invalid.'); }
}

const STRIPPED_ATTRIBUTES = new Set(['integrity', 'crossorigin', 'nonce', 'ping', 'download', 'target', 'srcdoc']);
const NEUTRALIZED_META = new Set(['content-security-policy', 'refresh', 'set-cookie']);

// Token-level rewriter: output is produced while the input is still arriving,
// so a page that streams for many seconds starts rendering at its first byte.
// Pipe decoded (string) HTML through the returned stream.
export function createHtmlRewriter(documentUrl, session) {
  const rewriter = new RewritingStream();
  let base = documentUrl;
  let baseLocked = false;
  let injected = false;
  let announced = 0;
  let skip = null;
  let capture = null;

  const bridgeScript = () => {
    injected = true;
    announced = session.resources.size;
    const config = JSON.stringify({
      sessionId: session.id, nonce: session.nonce, appOrigin: session.appOrigin,
      previewBase: session.previewOrigin, upstreamOrigin: session.origin,
      documentUrl, resources: Object.fromEntries(session.resources),
    }).replace(/</g, '\\u003c');
    // The resource table stays reachable so origins found later in the stream can be added.
    return `<script>(function(c){try{Object.defineProperty(window,'__prooflyRes',{value:c.resources,configurable:true})}catch(e){}(${getBridgeSource()})(c)})(${config});</script>`;
  };
  const announceResources = () => {
    if (!injected || session.resources.size === announced) return;
    announced = session.resources.size;
    const table = JSON.stringify(Object.fromEntries(session.resources)).replace(/</g, '\\u003c');
    rewriter.emitRaw(`<script>window.__prooflyRes&&Object.assign(window.__prooflyRes,${table});</script>`);
  };
  const flushCapture = () => {
    if (!capture) return;
    const { kind, buffer } = capture;
    capture = null;
    let output = buffer;
    if (kind === 'css') output = rewriteCss(buffer, base, session);
    else if (kind === 'js') output = rewriteJsSync(buffer, base, session);
    else if (kind === 'importmap') output = rewriteImportMap(buffer, base, session);
    rewriter.emitRaw(output);
  };

  rewriter.on('startTag', (tag, raw) => {
    const name = tag.tagName;
    if (skip) { if (name === skip.tag) skip.depth++; return; }
    if (!injected && name === 'head') { rewriter.emitRaw(raw); rewriter.emitRaw(bridgeScript()); return; }
    if (!injected && name !== 'html') rewriter.emitRaw(bridgeScript());
    const attribute = (key) => tag.attrs.find((item) => item.name === key)?.value;
    if (name === 'base' || name === 'meta' && NEUTRALIZED_META.has((attribute('http-equiv') ?? '').toLowerCase())) {
      if (name === 'base' && !baseLocked && attribute('href')) {
        try { base = new URL(attribute('href'), documentUrl).href; baseLocked = true; } catch { /* Use document URL. */ }
      }
      rewriter.emitRaw('<meta>');
      return;
    }
    if (name === 'iframe' || name === 'object' || name === 'embed') {
      rewriter.emitRaw('<span></span>');
      if (name !== 'embed') skip = { tag: name, depth: 1 };
      return;
    }
    let changed = false;
    // These policies are replaced by the gateway's constrained preview CSP.
    const kept = tag.attrs.filter((item) => !STRIPPED_ATTRIBUTES.has(item.name));
    if (kept.length !== tag.attrs.length) { tag.attrs = kept; changed = true; }
    if (name === 'input' && ['password', 'file'].includes(attribute('type'))) { set(tag, 'disabled', ''); changed = true; }
    if (name === 'form') { set(tag, 'action', blocked); set(tag, 'onsubmit', 'return false'); changed = true; }
    if (name === 'meta' && attribute('charset')) { set(tag, 'charset', 'utf-8'); changed = true; }
    for (const item of tag.attrs) {
      const before = item.value;
      if (['src', 'href', 'poster', 'background', 'xlink:href'].includes(item.name)) {
        const navigation = name === 'a' || name === 'area';
        item.value = mapUrl(item.value, base, session, { navigation, discover: !navigation });
        if (navigation && item.value === blocked) { set(tag, 'data-proofly-blocked', ''); changed = true; }
      } else if (['srcset', 'imagesrcset'].includes(item.name)) {
        item.value = parseSrcset(item.value).map((entry) => `${mapUrl(entry.url, base, session, { discover: true })}${entry.w ? ` ${entry.w}w` : entry.d ? ` ${entry.d}x` : ''}`).join(', ');
      } else if (item.name === 'style') {
        item.value = rewriteValue(item.value, base, session);
      }
      if (item.value !== before) changed = true;
    }
    if (changed) {
      // Foreign (SVG/XML) attributes arrive split into prefix and local name.
      tag.attrs = tag.attrs.map((item) => item.prefix ? { ...item, name: `${item.prefix}:${item.name}` } : item);
      rewriter.emitStartTag(tag);
    } else rewriter.emitRaw(raw);
    if (name === 'style') capture = { kind: 'css', end: 'style', buffer: '' };
    else if (name === 'script' && !attribute('src')) {
      const type = attribute('type') ?? '';
      if (!type || /^(?:module|text\/javascript|application\/javascript)$/.test(type)) capture = { kind: 'js', end: 'script', buffer: '' };
      else if (type === 'importmap') capture = { kind: 'importmap', end: 'script', buffer: '' };
    }
  });

  rewriter.on('endTag', (tag, raw) => {
    if (skip) { if (tag.tagName === skip.tag && --skip.depth === 0) skip = null; return; }
    if (capture && tag.tagName === capture.end) flushCapture();
    if (tag.tagName === 'head' || tag.tagName === 'body') announceResources();
    rewriter.emitRaw(raw);
  });

  rewriter.on('text', (_token, raw) => {
    if (skip) return;
    if (capture) capture.buffer += raw; else rewriter.emitRaw(raw);
  });

  // A truncated document can end inside a script or style element.
  const parseEnd = rewriter.onEof.bind(rewriter);
  rewriter.onEof = (...args) => { parseEnd(...args); flushCapture(); };
  return rewriter;
}

export async function rewriteHtml(source, documentUrl, session) {
  const rewriter = createHtmlRewriter(documentUrl, session);
  const output = [];
  rewriter.on('data', (chunk) => output.push(chunk));
  const done = new Promise((resolve, reject) => { rewriter.once('end', resolve); rewriter.once('error', reject); });
  rewriter.end(source);
  await done;
  return output.join('');
}
