// Builds public/data/lineage.json: a snapshot of the parent/child links Sefaria
// records between biblical figures, so the app can show a line of descent at
// once. The app still walks Sefaria live for anyone the snapshot lacks.
//
// One request at a time, more than a second apart. Run rarely.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data', 'lineage.json');
const API = 'https://www.sefaria.org/api/v2/topics/';
const GAP = 1200;
const CAP = 330;

// Starting points. Each is followed upward to the first ancestor Sefaria records.
const SEEDS = [
  'hezekiah', 'zedekiah', 'josiah', 'david', 'solomon', 'moses', 'aaron', 'miriam', 'joshua', 'caleb',
  'samuel', 'saul', 'jonathan', 'rachel', 'leah', 'rebecca', 'sarah', 'abraham', 'isaac', 'jacob', 'esau', 'ishmael', 'lot',
  'joseph', 'benjamin', 'judah', 'levi', 'reuben', 'simeon', 'issachar', 'zebulun', 'dan', 'naphtali', 'gad', 'asher', 'dinah',
  'ephraim', 'menasseh', 'boaz', 'ruth', 'naomi', 'esther', 'mordechai', 'daniel', 'ezra', 'nehemiah',
  'isaiah', 'jeremiah', 'ezekiel', 'samson', 'gideon', 'deborah', 'hannah', 'eli', 'elijah', 'elisha',
  'noah', 'shem', 'ham', 'japheth', 'pinchas', 'elazar', 'korach', 'tamar', 'perez', 'bezalel', 'jesse', 'obed',
  'absalom', 'adonijah', 'nathan', 'michal', 'bathsheba', 'abigail', 'yocheved', 'amram', 'kohath', 'zipporah', 'jethro',
  'cain', 'abel', 'seth', 'enoch', 'methuselah', 'eve', 'adam', 'job', 'jonah', 'hosea', 'joel', 'amos', 'micah', 'zechariah',
];
// Their children are fetched in full too, one generation down.
const HUBS = ['adam', 'noah', 'terach', 'abraham', 'isaac', 'jacob', 'judah', 'levi', 'joseph', 'kohath', 'amram', 'aaron', 'jesse', 'david', 'solomon', 'josiah', 'saul', 'leah', 'rachel'];

const CACHE = path.join(ROOT, '.lineage-cache.json');
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const saveCache = () => fs.writeFileSync(CACHE, JSON.stringify(cache));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const nodes = {};
const failed = [];
let fetched = 0;

async function fetchTopic(slug) {
  if (slug in cache) return cache[slug];
  const d = await fetchLive(slug);
  // Keep only what the snapshot needs; a record without a slug is not a topic.
  cache[slug] = d && d.slug ? { slug: d.slug, primaryTitle: d.primaryTitle, links: {
    'child-of': d.links?.['child-of'], 'parent-of': d.links?.['parent-of'], 'has-gender': d.links?.['has-gender'] } } : null;
  fetched++;
  if (fetched % 10 === 0) saveCache();
  return cache[slug];
}

async function fetchLive(slug) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await sleep(GAP);
    try {
      const res = await fetch(`${API}${encodeURIComponent(slug)}?with_links=1&with_refs=0`);
      const text = await res.text();
      if (res.ok) {
        const d = JSON.parse(text);
        if (d.error) return null;
        return d;
      }
      if (res.status === 404) return null;
      console.warn(`  ${slug}: HTTP ${res.status}, attempt ${attempt}`);
    } catch (e) {
      console.warn(`  ${slug}: ${e.message}, attempt ${attempt}`);
    }
    await sleep(2500 * attempt);
  }
  return null;
}

// A link record names the other topic by slug only.
const links = (d, type) => (d.links?.[type]?.links ?? []).map(l => ({ slug: l.topic, en: '', he: '' }));

/** "menasseh-(king-of-judah)" -> "Menasseh (King of Judah)", for anyone Sefaria could not name. */
const prettySlug = slug => slug.replace(/\d+$/, '').split('-').map(w => /^(of|the|ben|bat)$/.test(w) ? w : w.replace(/^(\(?)([a-z])/, (_, p, c) => p + c.toUpperCase())).join(' ');

function light(l) {
  if (!nodes[l.slug]) nodes[l.slug] = { en: l.en, he: l.he, p: [], full: false };
}

async function visit(slug, naming = false) {
  if (nodes[slug]?.full) return nodes[slug];
  if (fetched >= CAP) return null;
  const d = await fetchTopic(slug);
  if (!d) { failed.push(slug); return null; }
  const parents = links(d, 'child-of');
  const children = links(d, 'parent-of');
  const gender = d.links?.['has-gender']?.links?.[0]?.topic;
  const prior = nodes[d.slug]?.p ?? [];
  nodes[d.slug] = {
    en: (d.primaryTitle?.en ?? d.slug).trim(),
    he: (d.primaryTitle?.he ?? '').trim(),
    ...(gender === 'male' ? { g: 'm' } : gender === 'female' ? { g: 'f' } : {}),
    p: [...new Set([...parents.map(p => p.slug), ...prior])],
    c: children.map(c => c.slug),
    full: true,
  };
  parents.forEach(light);
  for (const c of children) {
    if (naming && !nodes[c.slug]) continue; // a naming pass adds no new people below
    light(c);
    if (!nodes[c.slug].p.includes(d.slug)) nodes[c.slug].p.push(d.slug);
  }
  console.log(`${String(Object.values(nodes).filter(n => n.full).length).padStart(3)} ${d.slug.padEnd(34)} parents: ${parents.map(p => p.slug).join(', ') || '-'}`);
  return nodes[d.slug];
}

async function climb(slug) {
  const seen = new Set();
  let frontier = [slug];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      if (seen.has(s)) continue;
      seen.add(s);
      const n = await visit(s);
      if (n) next.push(...n.p.filter(p => !nodes[p]?.full));
    }
    frontier = next;
  }
}

for (const seed of SEEDS) await climb(seed);
for (const hub of HUBS) {
  const n = nodes[hub];
  if (!n?.full) continue;
  for (const child of n.c) await climb(child);
}

// Naming passes: fetch everyone known only as somebody's parent or child.
for (let pass = 0; pass < 3; pass++) {
  const unnamed = Object.entries(nodes).filter(([, n]) => !n.full).map(([s]) => s);
  if (!unnamed.length) break;
  for (const s of unnamed) await visit(s, true);
}
saveCache();
for (const [slug, n] of Object.entries(nodes)) { delete n.c; if (!n.en) n.en = prettySlug(slug); }
const out = {
  built: new Date().toISOString().slice(0, 10),
  source: 'Sefaria topics (child-of links), sefaria.org/api/v2/topics',
  note: 'Links are facts recorded by Sefaria. Nodes marked full were fetched; the rest are known only as a parent or child of one.',
  nodes,
};
fs.writeFileSync(OUT, JSON.stringify(out));
const full = Object.values(nodes).filter(n => n.full).length;
console.log(`\n${Object.keys(nodes).length} people (${full} fetched in full), ${fetched} requests -> ${OUT}`);
if (failed.length) console.log(`No such topic: ${[...new Set(failed)].join(', ')}`);
