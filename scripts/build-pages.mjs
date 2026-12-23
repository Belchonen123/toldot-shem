// Copies the production build into docs/, the folder GitHub Pages serves from
// the main branch. Run through `npm run build:pages`, then commit docs/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DOCS = path.join(ROOT, 'docs');

if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('Run `npm run build` first.');
fs.rmSync(DOCS, { recursive: true, force: true });
fs.cpSync(DIST, DOCS, { recursive: true });
fs.writeFileSync(path.join(DOCS, '.nojekyll'), '');
const files = fs.readdirSync(DOCS, { recursive: true }).length;
console.log(`docs/ rebuilt: ${files} files`);
