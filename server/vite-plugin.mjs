import { createGateway } from './gateway.mjs';

export default function prooflyGateway() {
  let gateway;
  async function configure(server) {
    gateway = await createGateway();
    server.middlewares.use((request, response, next) => {
      // Keep local app storage scoped to 127.0.0.1; other hosts (hosted remote
      // previews) are served as-is and validated per-request by the gateway.
      const host = request.headers.host ?? '';
      if (/^localhost:\d+$/.test(host) && ['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(307, { location: `http://127.0.0.1:${host.split(':')[1]}${request.url}` }); response.end(); return;
      }
      next();
    });
    server.middlewares.use(gateway.middleware);
    server.httpServer?.once('close', () => gateway?.close());
  }
  return { name: 'proofly-preview-gateway', configureServer: configure, configurePreviewServer: configure, closeBundle() { gateway?.close(); } };
}
