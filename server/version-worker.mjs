import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { fetchPublic } from './upstream.mjs';
import { publicUrl } from './policy.mjs';
import { parse } from 'parse5';
import { rewriteHtml } from './rewrite.mjs';

function staticAssets(html, base) {
  const urls = new Set();
  function visit(node) {
    const attrs = Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]));
    const raw = node.tagName === 'script' ? attrs.src : node.tagName === 'link' && /\bstylesheet\b/.test(attrs.rel || '') ? attrs.href : null;
    if (raw) {
      try { const url = new URL(raw, base); if (url.origin === base.origin) { url.hash = ''; urls.add(url.href); } } catch { /* Malformed upstream URL is not a capture target. */ }
    }
    for (const child of node.childNodes || []) visit(child);
  }
  visit(parse(html));
  return [...urls].sort().slice(0, 8);
}

// Only the server owns this key. A durable database lease makes multiple gateway
// replicas safe and makes an interrupted capture available again after restart.
export function startVersionWorker(env = process.env) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.warn('[proofly] Version capture is waiting for SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.');
    return { close() {} };
  }
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, {
      ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000),
    }) },
  });
  let stopped = false;
  let timer;
  async function tick() {
    try {
      let { data: job, error } = await db.rpc('claim_version_capture');
      if (error) throw error;
      let observing = false;
      if (!job) {
        const observation = await db.rpc('claim_version_observation');
        if (observation.error) throw observation.error;
        job = observation.data;
        observing = true;
      }
      if (job) {
        const observations = [];
        let failure = null;
        try {
          const base = publicUrl(job.websiteUrl);
          if (!Array.isArray(job.pages) || job.pages.length < 1 || job.pages.length > 20) throw new Error('Invalid page scope.');
          // Three bounded requests at a time; 20 pages finish within the 10-minute
          // lease even when individual upstream requests reach their timeout.
          for (let i = 0; i < job.pages.length; i += 3) {
            const captured = await Promise.all(job.pages.slice(i, i + 3).map(async path => {
              if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) throw new Error('Invalid page path.');
              const target = new URL(path, base);
              if (target.pathname === base.pathname && !target.search) target.search = base.search;
              if (target.origin !== base.origin) throw new Error('Page is outside the project origin.');
              const result = await fetchPublic(target.href, {
                allowRedirect: (next, previous) => next.hostname.replace(/^www\./, '') === previous.hostname.replace(/^www\./, ''),
              });
              if (result.status < 200 || result.status >= 300) throw new Error(`Page ${path} returned HTTP ${result.status}.`);
              if (!/\btext\/html\b|\bapplication\/xhtml\+xml\b/i.test(result.headers['content-type'] || '')) throw new Error(`Page ${path} did not return an HTML document.`);
              const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(result.headers['content-type'] || '')?.[1] || 'utf-8';
              const html = new TextDecoder(charset).decode(result.body);
              if (!observing) {
                // Validate the same rewrite capability as the preview gateway.
                // This probe produces no public session and stores no executable HTML.
                await rewriteHtml(html, result.url.href, {
                  id: job.versionId, nonce: job.leaseToken, origin: result.url.origin,
                  appOrigin: 'https://proofly.invalid', previewOrigin: 'https://preview.proofly.invalid', resources: new Map(),
                });
              }
              const assets = [];
              const urls = staticAssets(html, result.url);
              for (let start = 0; start < urls.length; start += 4) {
                assets.push(...await Promise.all(urls.slice(start, start + 4).map(async url => {
                  const asset = await fetchPublic(url);
                  if (asset.status < 200 || asset.status >= 300) throw new Error(`A script or stylesheet on ${path} could not be observed.`);
                  return { url, fingerprint: createHash('sha256').update(asset.body).digest('hex') };
                })));
              }
              const fingerprint = createHash('sha256').update(result.body).update(JSON.stringify(assets)).digest('hex');
              return { path, url: result.url.href, status: result.status,
                fingerprint, assets, coverage: 'server-response-and-up-to-8-same-origin-scripts-styles', observedAt: new Date().toISOString() };
            }));
            observations.push(...captured);
          }
        } catch (error) {
          failure = error instanceof Error ? error.message : 'Could not capture the selected pages.';
        }
        const { error: finishError } = await db.rpc(observing ? 'finish_version_observation' : 'finish_version_capture', {
          target_version: job.versionId, lease_token: job.leaseToken, observations, failure,
        });
        if (finishError) throw finishError;
      }
    } catch (error) {
      // Never log credentials, response headers, or whole client error objects.
      console.warn('[proofly] Version capture worker:', error.message || 'Database request failed.');
    } finally {
      if (!stopped) { timer = setTimeout(tick, 5_000); timer.unref?.(); }
    }
  }
  void tick();
  return { close() { stopped = true; clearTimeout(timer); } };
}
