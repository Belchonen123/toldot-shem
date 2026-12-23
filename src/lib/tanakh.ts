// Exact-word search over the consonantal Tanakh index (public/data/tanakh.json).
import { baseLetter, PREFIX_LETTERS } from './hebrew';

export interface TanakhData {
  meta: { edition: string; license: string; source: string; via: string; built: string; verses: number; words: number; note: string };
  books: { en: string; he: string; sec: string; ch: string[][] }[];
}

export interface VerseRef {
  id: number;
  book: number;       // index into books
  bookEn: string;
  bookHe: string;
  section: string;    // Torah | Prophets | Writings
  chapter: number;    // 1-based
  verse: number;      // 1-based
  ref: string;        // "Isaiah 51:3"
  url: string;        // "Isaiah.51.3"
  text: string;       // consonantal words
}

export interface FormCount { form: string; verses: number[] }

export class Tanakh {
  readonly meta: TanakhData['meta'];
  readonly bookNames: { en: string; he: string; sec: string }[];
  private text: string[] = [];        // consonantal verse text by id
  private bookOf: Uint8Array;
  private chapterOf: Uint16Array;
  private verseOf: Uint16Array;
  private index = new Map<string, number[]>(); // word -> verse ids, ascending, unique

  /**
   * Builds the whole index at once. In a browser use Tanakh.load instead: it
   * does the same work one book at a time, so the page never freezes.
   */
  constructor(data: TanakhData, indexNow = true) {
    this.meta = data.meta;
    this.bookNames = data.books.map(b => ({ en: b.en, he: b.he, sec: b.sec }));
    const n = data.meta.verses;
    this.bookOf = new Uint8Array(n);
    this.chapterOf = new Uint16Array(n);
    this.verseOf = new Uint16Array(n);
    if (indexNow) for (let b = 0; b < data.books.length; b++) this.addBook(data, b);
  }

  private addBook(data: TanakhData, b: number): void {
    for (let c = 0; c < data.books[b].ch.length; c++) this.addChapter(data, b, c);
  }

  private addChapter(data: TanakhData, b: number, c: number): void {
    let id = this.text.length;
    for (const [v, verse] of data.books[b].ch[c].entries()) {
      this.text.push(verse);
      this.bookOf[id] = b; this.chapterOf[id] = c + 1; this.verseOf[id] = v + 1;
      if (verse) {
        for (const w of verse.split(' ')) {
          let list = this.index.get(w);
          if (!list) { list = []; this.index.set(w, list); }
          if (list[list.length - 1] !== id) list.push(id);
        }
      }
      id++;
    }
  }

  /**
   * Index the Tanakh in short slices, handing the page back whenever a slice
   * has run for `budgetMs`. A slow phone gets more, shorter slices; none is long.
   */
  static async load(
    data: TanakhData,
    pause: () => Promise<void> = () => new Promise(r => setTimeout(r, 0)),
    budgetMs = 6,
    now: () => number = () => performance.now(),
  ): Promise<Tanakh> {
    const t = new Tanakh(data, false);
    let started = now();
    for (let b = 0; b < data.books.length; b++) {
      for (let c = 0; c < data.books[b].ch.length; c++) {
        t.addChapter(data, b, c);
        if (now() - started >= budgetMs) { await pause(); started = now(); }
      }
    }
    return t;
  }

  get verseCount(): number { return this.text.length; }
  get distinctWords(): number { return this.index.size; }

  ref(id: number): VerseRef {
    const b = this.bookOf[id];
    const { en, he, sec } = this.bookNames[b];
    const chapter = this.chapterOf[id], verse = this.verseOf[id];
    return {
      id, book: b, bookEn: en, bookHe: he, section: sec, chapter, verse,
      ref: `${en} ${chapter}:${verse}`,
      url: `${en.replace(/ /g, '_')}.${chapter}.${verse}`,
      text: this.text[id],
    };
  }

  /** Verses that contain the word as a separate word. */
  word(word: string): number[] {
    return this.index.get(word) ?? [];
  }

  /** Verses that contain the words consecutively. */
  phrase(words: string[]): number[] {
    if (words.length === 0) return [];
    if (words.length === 1) return this.word(words[0]);
    const needle = ` ${words.join(' ')} `;
    // Start from the rarest word to keep the scan small.
    let seed = this.word(words[0]);
    for (const w of words) { const l = this.word(w); if (l.length < seed.length) seed = l; }
    return seed.filter(id => ` ${this.text[id]} `.includes(needle));
  }

  /** The word with attached prefix letters (ו ב ה כ ל מ ש), listed form by form. */
  prefixed(word: string): FormCount[] {
    // Every run of one to three prefix letters is tried directly (399 lookups),
    // which is far cheaper than testing all forty thousand distinct words.
    const out: FormCount[] = [];
    let runs = [''];
    for (let len = 1; len <= 3; len++) {
      runs = runs.flatMap(r => [...PREFIX_LETTERS].map(ch => r + ch));
      for (const r of runs) {
        const verses = this.index.get(r + word);
        if (verses) out.push({ form: r + word, verses });
      }
    }
    return out.sort((a, b) => b.verses.length - a.verses.length || a.form.localeCompare(b.form, 'he'));
  }

  /** How many of the given verses fall in each book. */
  byBook(ids: number[]): number[] {
    const counts = new Array<number>(this.bookNames.length).fill(0);
    for (const id of ids) counts[this.bookOf[id]]++;
    return counts;
  }

  /**
   * Verses that open with the first letter of a name and close with its last
   * letter (final forms count as their base letter).
   */
  nameVerses(name: string): number[] {
    const letters = name.replace(/ /g, '');
    if (!letters) return [];
    const first = baseLetter(letters[0]);
    const last = baseLetter(letters[letters.length - 1]);
    const out: number[] = [];
    for (let id = 0; id < this.text.length; id++) {
      const t = this.text[id];
      if (t && baseLetter(t[0]) === first && baseLetter(t[t.length - 1]) === last) out.push(id);
    }
    return out;
  }

  /** Verses holding both words, plus neighbouring verses that hold one each. */
  together(a: number[], b: number[]): { same: number[]; adjacent: [number, number][] } {
    const setB = new Set(b);
    const same = a.filter(id => setB.has(id));
    const sameSet = new Set(same);
    const adjacent: [number, number][] = [];
    const seen = new Set<string>();
    const sameChapter = (x: number, y: number) =>
      this.bookOf[x] === this.bookOf[y] && this.chapterOf[x] === this.chapterOf[y];
    for (const id of a) {
      for (const other of [id - 1, id + 1]) {
        if (other < 0 || other >= this.text.length || !setB.has(other) || !sameChapter(id, other)) continue;
        if (sameSet.has(id) && sameSet.has(other)) continue;
        const pair: [number, number] = id < other ? [id, other] : [other, id];
        const key = pair.join('-');
        if (!seen.has(key)) { seen.add(key); adjacent.push(pair); }
      }
    }
    adjacent.sort((x, y) => x[0] - y[0]);
    return { same, adjacent };
  }

  /** A span of consecutive verses as one Sefaria reference, e.g. "Isaiah 51:2-3". */
  spanRef(first: number, last: number): { ref: string; url: string } {
    const a = this.ref(first), b = this.ref(last);
    if (first === last) return { ref: a.ref, url: a.url };
    return { ref: `${a.bookEn} ${a.chapter}:${a.verse}-${b.verse}`, url: `${a.url}-${b.verse}` };
  }
}

/** Union of several ascending id lists, ascending and unique. */
export function union(lists: number[][]): number[] {
  return [...new Set(lists.flat())].sort((x, y) => x - y);
}
