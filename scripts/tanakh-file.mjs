// How public/data/tanakh.json is laid out on disk.
//
// It is ordinary JSON, written one book to a line:
//
//   {"meta":{…},"books":[
//   {"en":"Genesis",…},
//   …
//   {"en":"II Chronicles",…}
//   ]}
//
// Anything that reads JSON reads it as before. The app reads it line by line as
// it downloads and indexes each book as it lands, so a slow phone never has to
// parse 2.8 MB in one step. (src/lib/tanakh.ts, Tanakh.stream)
import fs from 'node:fs';

export function serializeTanakh(data) {
  const { books, ...rest } = data;
  const head = JSON.stringify({ ...rest, books: [] }).replace(/\[\]\}$/, '[');
  if (!head.endsWith('"books":[')) throw new Error('books must be the last key');
  return [head, ...books.map((b, i) => JSON.stringify(b) + (i < books.length - 1 ? ',' : '')), ']}'].join('\n') + '\n';
}

export function writeTanakh(file, data) {
  const text = serializeTanakh(data);
  const back = JSON.parse(text);
  if (JSON.stringify(back) !== JSON.stringify(data)) throw new Error('The line layout changed the data');
  fs.writeFileSync(file, text);
}

// `node scripts/tanakh-file.mjs <file>` rewrites an existing file in this layout without fetching anything.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()) && process.argv[2]) {
  const file = process.argv[2];
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  writeTanakh(file, data);
  console.log(`${file}: ${data.books.length} books, one to a line, ${(fs.statSync(file).size / 1e6).toFixed(2)} MB`);
}
