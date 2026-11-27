// Zero-dependency local preview. No database, third-party requests or customer data collection.
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, stat } from 'node:fs/promises';
import { onRequest as status } from '../functions/api/status.js';
const root = fileURLToPath(new URL('../public/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8'
};
http
  .createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://preview.invalid');
      const p = decodeURIComponent(u.pathname);
      if (p === '/api/status') {
        const r = await status({ request: new Request(u, { method: req.method }), env: {} });
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(await r.text());
        return;
      }
      if (p.startsWith('/api/')) {
        res.writeHead(p === '/api/orders' ? 503 : 404, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        });
        res.end(JSON.stringify({ error: 'پیش‌نمایش محلی؛ هیچ سفارشی ذخیره نمی‌شود.' }));
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { Allow: 'GET, HEAD' });
        res.end();
        return;
      }
      const filename = path.resolve(root, '.' + (p.endsWith('/') ? p + 'index.html' : p));
      const rel = path.relative(root, filename);
      if (
        rel.startsWith('..') ||
        path.isAbsolute(rel) ||
        rel.split(path.sep).some((v) => v.startsWith('.') || v.startsWith('_'))
      )
        throw new Error();
      if (!(await stat(filename)).isFile()) throw new Error();
      const bytes = await readFile(filename);
      res.writeHead(200, {
        'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(await readFile(path.join(root, '404.html'), 'utf8').catch(() => 'Not found'));
    }
  })
  .listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0', () =>
    console.log(`Parsehbazar storefront • port ${process.env.PORT || 3000} • demo mode`)
  );
