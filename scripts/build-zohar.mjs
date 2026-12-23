// Builds public/data/zohar-sections.json: the sections of the Zohar as Sefaria
// arranges them (one per weekly portion, plus a few independent treatises).
// One request.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data', 'zohar-sections.json');
const cached = process.argv[2];
const index = cached
  ? JSON.parse(fs.readFileSync(cached, 'utf8'))
  : await (await fetch('https://www.sefaria.org/api/v2/raw/index/Zohar')).json();

const sections = index.schema.nodes
  .filter(n => n.nodeType === 'JaggedArrayNode')
  .map(n => ({
    en: n.titles.find(t => t.lang === 'en' && t.primary).text,
    he: n.titles.find(t => t.lang === 'he' && t.primary).text,
    chapters: (n.index_offsets_by_depth?.['2'] ?? []).length,
  }));

fs.writeFileSync(OUT, JSON.stringify({
  built: new Date().toISOString().slice(0, 10),
  source: 'Sefaria index record for the Zohar (sefaria.org/api/v2/raw/index/Zohar)',
  sections,
}, null, 1));
console.log(`${sections.length} sections -> ${OUT}`);
