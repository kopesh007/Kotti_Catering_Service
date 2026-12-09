import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { createServer, preview } from 'vite';
import api from '../api/kotti.mjs';
import health from '../api/db-health.mjs';

const bridge = {
  name: 'kotti-local-cloud-api',
  configureServer({ middlewares }) {
    addApiRoutes(middlewares);
  },
  configurePreviewServer({ middlewares }) {
    addApiRoutes(middlewares);
  },
};

function addApiRoutes(middlewares) {
  middlewares.use(async (incoming, outgoing, next) => {
      const url = new URL(incoming.url, `http://${incoming.headers.host ?? `127.0.0.1:${port}`}`);
      const handler = url.pathname === '/api/kotti' ? api : url.pathname === '/api/db-health' ? health : null;
      if (!handler) return next();

      try {
        const headers = new Headers();
        for (const [name, value] of Object.entries(incoming.headers)) {
          if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
        }
        headers.set('x-vercel-forwarded-for', incoming.socket.remoteAddress ?? 'local');
        const method = incoming.method ?? 'GET';
        const hasBody = method !== 'GET' && method !== 'HEAD';
        const request = new Request(url, {
          method, headers, ...(hasBody ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
        });
        const response = await handler.fetch(request);
        outgoing.writeHead(response.status, Object.fromEntries(response.headers));
        if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
        else outgoing.end();
      } catch {
        if (!outgoing.headersSent) outgoing.writeHead(500);
        outgoing.end();
      }
  });
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { port: { type: 'string' }, host: { type: 'string' }, strictPort: { type: 'boolean' } },
});
const isDev = positionals[0] === 'dev';
const port = Number(values.port ?? process.env.KOTTI_PORT ?? (isDev ? '5173' : '4181'));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid cloud app port.');
const address = { host: values.host ?? '127.0.0.1', port, strictPort: true };
const plugins = [bridge];
if (isDev) {
  const server = await createServer({ plugins, server: address });
  await server.listen();
  server.printUrls();
} else {
  const server = await preview({ plugins, build: { outDir: process.env.KOTTI_PREVIEW_DIR ?? 'dist' }, preview: address });
  server.printUrls();
}
