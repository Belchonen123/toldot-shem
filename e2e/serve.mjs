// Serves the published folder (docs/) under /toldot-shem/, the way GitHub Pages
// will: same sub-path, text compressed with gzip. Port: first argument, or 5181.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const BASE = '/toldot-shem/';
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 5181);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg']);
const zipped = new Map(); // path -> gzip bytes, made once

http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/robots.txt') { res.writeHead(404).end('Not found'); return; } // the site root is not this project's
  if (!url.pathname.startsWith(BASE)) { res.writeHead(302, { location: BASE }).end(); return; }
  const rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end('Not found'); return; }
  const ext = path.extname(file);
  const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'max-age=600' };
  if (TEXT.has(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
    const key = `${file}:${fs.statSync(file).mtimeMs}`;
    if (!zipped.has(key)) zipped.set(key, zlib.gzipSync(fs.readFileSync(file)));
    res.writeHead(200, { ...headers, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }).end(zipped.get(key));
    return;
  }
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`serving docs/ at http://localhost:${PORT}${BASE}`));
