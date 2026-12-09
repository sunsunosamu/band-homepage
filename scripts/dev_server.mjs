// Local preview with a working guestbook: static files plus /api/guestbook backed by an in-memory KV.
// Run: ADMIN_TOKEN=test node scripts/dev_server.mjs [port]   (data is lost when it stops)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2] || 8931);
const data = new Map();
globalThis.guestbook_kv = {
  async get(k, o) { const v = data.get(k); return v == null ? null : (o === 'json' || o?.type === 'json') ? JSON.parse(v) : v; },
  async put(k, v) { data.set(k, v); },
  async delete(k) { data.delete(k); },
  async list({ prefix = '', limit = 256, cursor } = {}) {
    const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? keys.indexOf(cursor) : 0;
    const next = keys[start + limit];
    return { complete: !next, cursor: next || null, keys: keys.slice(start, start + limit).map((key) => ({ key })) };
  },
};
const api = await import('../edge-functions/api/guestbook.js');
const env = { ADMIN_TOKEN: process.env.ADMIN_TOKEN || '', IP_SALT: 'dev' };
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif', '.woff2': 'font/woff2', '.json': 'application/json' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/guestbook') {
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });
    const request = new Request(url, { method: req.method, headers: { ...req.headers, 'x-forwarded-for': req.socket.remoteAddress }, body });
    const fn = api[`onRequest${req.method[0]}${req.method.slice(1).toLowerCase()}`];
    const out = fn ? await fn({ request, env, params: {} }) : new Response('method not allowed', { status: 405 });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
  }
  const path = normalize(join(root, decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname)));
  if (!path.startsWith(root)) { res.writeHead(403); return res.end(); }
  try {
    const file = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(file);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`dev server on http://127.0.0.1:${port}`));
