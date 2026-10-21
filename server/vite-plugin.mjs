// Vite plugin entry for the preview gateway.
//
// This file is intentionally dependency-free: it is imported while Vite resolves
// its config, so a static import of gateway.mjs would drag parse5/postcss and
// friends into every `vite build` and `vite dev`. On hosted sandboxes
// (Bolt.new, StackBlitz) that turns one missing package into a config load
// failure that kills the whole app. The gateway is therefore imported lazily
// when the dev/preview server actually starts.

export default function prooflyGateway() {
  let gateway;
  let loading;
  let versionWorker;

  function create() {
    loading ??= import('./gateway.mjs?v=16')
      .then(({ createGateway }) => createGateway())
      .then((created) => { gateway = created; return created; })
      .catch((error) => { loading = undefined; throw error; });
    return loading;
  }

  async function configure(server) {
    const { startVersionWorker } = await import('./version-worker.mjs');
    const { loadEnv } = await import('vite');
    versionWorker ??= startVersionWorker({ ...loadEnv(server.config.mode, server.config.envDir, ''), ...process.env });
    let created;
    try {
      created = await create();
    } catch (error) {
      // Keep the app runnable: the review UI still loads, only live preview is off.
      server.config.logger.warn(
        `[proofly] preview gateway disabled: ${error?.message ?? error}\n`
        + '[proofly] run "npm install" in this environment to enable live preview.',
      );
      return;
    }
    server.middlewares.use((request, response, next) => {
      // Keep local app storage scoped to 127.0.0.1 in pure local development;
      // other hosts (hosted remote previews / Bolt.new / WebContainers) are served as-is.
      const hasProxy = Boolean(
        request.headers['x-forwarded-host'] ||
        request.headers['x-forwarded-proto'] ||
        request.headers['x-forwarded-for'] ||
        request.headers['forwarded'] ||
        request.headers['x-real-ip'] ||
        process.versions?.webcontainer ||
        process.env?.BOLT ||
        process.env?.STACKBLITZ
      );
      const host = request.headers.host ?? '';
      if (!hasProxy && /^localhost:\d+$/.test(host) && ['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(307, { location: `http://127.0.0.1:${host.split(':')[1]}${request.url}` });
        response.end();
        return;
      }
      next();
    });
    server.middlewares.use(created.middleware);
    server.httpServer?.once('close', () => { created.close(); versionWorker?.close(); });
  }

  return {
    name: 'proofly-preview-gateway',
    configureServer: configure,
    configurePreviewServer: configure,
    closeBundle() { gateway?.close(); versionWorker?.close(); },
  };
}
