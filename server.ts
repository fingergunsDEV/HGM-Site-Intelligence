import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';

// In this container architecture, NGINX is the public reverse proxy on port 8080
// and forwards all inbound traffic to localhost:3000.
// Node must strictly bind to port 3000 (or DEFAULT_APP_PORT) to avoid EADDRINUSE on 8080.
const targetPort = parseInt(
  process.env.DEFAULT_APP_PORT || (process.env.PORT && process.env.PORT !== '8080' ? process.env.PORT : '3000'),
  10
);
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url || '/', true);
    handle(req, res, parsedUrl);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && targetPort !== 3000) {
      console.warn(`[server.ts] Port ${targetPort} in use, falling back to port 3000`);
      server.listen(3000, () => {
        console.log(`> Site Intelligence Platform ready on http://localhost:3000`);
      });
    } else {
      console.error('[server.ts] Fatal server error:', err);
      process.exit(1);
    }
  });

  server.listen(targetPort, () => {
    console.log(`> Site Intelligence Platform ready on http://localhost:${targetPort}`);
  });
}).catch((err) => {
  console.error('[server.ts] Failed to prepare Next.js app:', err);
  process.exit(1);
});
