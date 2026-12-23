// Builds dist-single/Toldot Shem.html: the whole app in one file that opens
// with a double-click (no server). Run after `npm run build`.
//
// Styles, script, fonts and the three data files are written into the page.
// Passages are still fetched from Sefaria while reading, so it needs a connection.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'dist-single');
const OUT = path.join(OUT_DIR, 'Toldot Shem.html');

if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('Run `npm run build` first.');
let html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const read = rel => fs.readFileSync(path.join(DIST, rel.replace(/^\.?\//, '')));
const safe = s => s.replace(/<\/(script|style)/gi, '<\\/$1');

// styles, with the fonts they reference written in
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, href) => {
  const dir = path.posix.dirname(href);
  const css = read(href).toString('utf8').replace(/url\(([^)]+\.woff2)\)/g, (_m, u) => {
    const file = path.posix.join(dir, u.replace(/^["']|["']$/g, ''));
    return `url(data:font/woff2;base64,${read(file).toString('base64')})`;
  });
  return `<style>${safe(css)}</style>`;
});

// the three data files, before the app script reads them
const data = {};
for (const f of ['data/tanakh.json', 'data/lineage.json', 'data/zohar-sections.json']) data[f] = JSON.parse(read(f).toString('utf8'));
const dataTag = `<script>window.__TOLDOT_DATA__=${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

// the script itself
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, src) =>
  `${dataTag}\n<script type="module">${safe(read(src).toString('utf8'))}</script>`);

// the icon
html = html.replace(/<link rel="icon"[^>]*>/, () =>
  `<link rel="icon" href="data:image/svg+xml;base64,${read('favicon.svg').toString('base64')}" />`);

if (/(src|href)="\.?\/?assets\//.test(html)) throw new Error('Something was left pointing at the assets folder.');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB)`);
