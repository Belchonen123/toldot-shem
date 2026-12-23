// Builds public/data/tanakh.json: a consonantal index of the Hebrew Tanakh.
//
// Source: the Sefaria Export bucket (made for bulk download), edition
// "Miqra according to the Masorah" (CC-BY-SA). 39 requests, one per book.
// Vowel and cantillation marks are removed and words are split at punctuation,
// the method stated in the reference name packet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeTanakh } from './tanakh-file.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data', 'tanakh.json');
const BUCKET = 'https://storage.googleapis.com/sefaria-export/json/Tanakh';
const VERSION = 'Miqra according to the Masorah';

const BOOKS = [
  ['Torah', 'Genesis'], ['Torah', 'Exodus'], ['Torah', 'Leviticus'], ['Torah', 'Numbers'], ['Torah', 'Deuteronomy'],
  ['Prophets', 'Joshua'], ['Prophets', 'Judges'], ['Prophets', 'I Samuel'], ['Prophets', 'II Samuel'],
  ['Prophets', 'I Kings'], ['Prophets', 'II Kings'], ['Prophets', 'Isaiah'], ['Prophets', 'Jeremiah'], ['Prophets', 'Ezekiel'],
  ['Prophets', 'Hosea'], ['Prophets', 'Joel'], ['Prophets', 'Amos'], ['Prophets', 'Obadiah'], ['Prophets', 'Jonah'],
  ['Prophets', 'Micah'], ['Prophets', 'Nahum'], ['Prophets', 'Habakkuk'], ['Prophets', 'Zephaniah'], ['Prophets', 'Haggai'],
  ['Prophets', 'Zechariah'], ['Prophets', 'Malachi'],
  ['Writings', 'Psalms'], ['Writings', 'Proverbs'], ['Writings', 'Job'], ['Writings', 'Song of Songs'], ['Writings', 'Ruth'],
  ['Writings', 'Lamentations'], ['Writings', 'Ecclesiastes'], ['Writings', 'Esther'], ['Writings', 'Daniel'],
  ['Writings', 'Ezra'], ['Writings', 'Nehemiah'], ['Writings', 'I Chronicles'], ['Writings', 'II Chronicles'],
];

/** Strip markup, vowels and cantillation; return space-separated Hebrew words. */
export function consonantal(raw) {
  return String(raw)
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')                    // footnote markers
    .replace(/<i class="footnote"[^>]*>.*?<\/i>/gi, '')       // editors' footnotes are not scripture
    .replace(/[\u034F\u200B-\u200F\u2060\uFEFF]/g, '')        // invisible joiners inside words
    .replace(/<br\s*\/?>/gi, ' ')        // line breaks separate words
    .replace(/<[^>]*>/g, '')             // other tags (large and small letters) sit inside words
    .replace(/&[a-z#0-9]+;/gi, ' ')      // HTML entities
    .replace(/\{[^}]*\}/g, ' ')          // open/closed section marks {פ} {ס}
    .replace(/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g, '') // cantillation + vowels
    .replace(/[^\u05D0-\u05EA]+/g, ' ')  // everything that is not a Hebrew letter splits words
    .trim();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchBook(section, book) {
  const url = `${BUCKET}/${section}/${encodeURIComponent(book)}/Hebrew/${encodeURIComponent(VERSION)}.json`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    console.warn(`  ${book}: HTTP ${res.status}, attempt ${attempt}`);
    await sleep(1500 * attempt);
  }
  throw new Error(`Could not fetch ${book}`);
}

const books = [];
let verses = 0, words = 0, license = '', source = '';
for (const [section, book] of BOOKS) {
  const d = await fetchBook(section, book);
  if (d.versionTitle !== VERSION) throw new Error(`${book}: unexpected version ${d.versionTitle}`);
  license = d.license; source = d.versionSource;
  const ch = d.text.map(chapter => chapter.map(v => consonantal(v)));
  for (const c of ch) for (const v of c) { verses++; words += v ? v.split(' ').length : 0; }
  books.push({ en: d.title, he: d.heTitle, sec: section, ch });
  console.log(`${d.title.padEnd(16)} ${String(ch.length).padStart(3)} chapters`);
  await sleep(250);
}

const out = {
  meta: {
    edition: VERSION,
    license,
    source,
    via: 'Sefaria Export (storage.googleapis.com/sefaria-export)',
    built: new Date().toISOString().slice(0, 10),
    verses,
    words,
    note: 'Consonantal text: vowel and cantillation marks removed, words split at punctuation. Derived work shared under the same CC-BY-SA licence.',
  },
  books,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
writeTanakh(OUT, out);   // one book to a line, so the app can read it as it downloads
console.log(`\n${verses} verses, ${words} words -> ${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(2)} MB)`);
