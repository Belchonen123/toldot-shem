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

export type TanakhBook = TanakhData['books'][number];

const soon = (): Promise<void> => new Promise(r => setTimeout(r, 0));
const clock = (): number => performance.now();

export class Tanakh {
  readonly meta: TanakhData['meta'];
  readonly bookNames: { en: string; he: string; sec: string }[] = [];
  private text: string[] = [];        // consonantal verse text by id
  private bookOf: Uint8Array;
  private chapterOf: Uint16Array;
  private verseOf: Uint16Array;
  private index = new Map<string, number[]>(); // word -> verse ids, ascending, unique

  /**
   * Builds the whole index at once. In a browser use Tanakh.stream or Tanakh.load
   * instead: they do the same work in short turns, so the page never freezes.
   */
  constructor(data: Pick<TanakhData, 'meta'> & Partial<TanakhData>, indexNow = true) {
    this.meta = data.meta;
    const n = data.meta.verses;
    this.bookOf = new Uint8Array(n);
    this.chapterOf = new Uint16Array(n);
    this.verseOf = new Uint16Array(n);
    if (indexNow) for (const book of data.books ?? []) {
      const b = this.openBook(book);
      for (let c = 0; c < book.ch.length; c++) this.addChapter(book, b, c);
    }
  }

  private openBook(book: TanakhBook): number {
    this.bookNames.push({ en: book.en, he: book.he, sec: book.sec });
    return this.bookNames.length - 1;
  }

  private addChapter(book: TanakhBook, b: number, c: number): void {
    let id = this.text.length;
    for (const [v, verse] of book.ch[c].entries()) {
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

  /** Index one book in short turns, handing the page back whenever a turn has run for `budgetMs`. */
  private async addBook(book: TanakhBook, pause: () => Promise<void>, budgetMs: number, now: () => number, started: number): Promise<number> {
    const b = this.openBook(book);
    for (let c = 0; c < book.ch.length; c++) {
      this.addChapter(book, b, c);
      if (now() - started >= budgetMs) { await pause(); started = now(); }
    }
    return started;
  }

  /**
   * Index a Tanakh that is already in memory, in short turns. A slow phone gets
   * more, shorter turns; none is long.
   */
  static async load(
    data: TanakhData,
    pause: () => Promise<void> = soon,
    budgetMs = 6,
    now: () => number = clock,
  ): Promise<Tanakh> {
    const t = new Tanakh(data, false);
    let started = now();
    for (const book of data.books) started = await t.addBook(book, pause, budgetMs, now, started);
    return t;
  }

  /**
   * Index the Tanakh while its file is still arriving. The file is written one
   * book to a line (see scripts/tanakh-file.mjs): the first line carries the
   * facts about the edition, each line after it one book, and the last closes
   * the list. Each book is parsed and indexed on its own, so no single step is
   * long, and the first books are ready before the last have downloaded.
   */
  static async stream(
    lines: AsyncIterable<string>,
    pause: () => Promise<void> = soon,
    budgetMs = 6,
    now: () => number = clock,
  ): Promise<Tanakh> {
    let t: Tanakh | null = null;
    let closed = false;
    for await (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (!t) {
        if (!line.endsWith('"books":[')) throw new Error('The Tanakh index is not in the expected form');
        t = new Tanakh(JSON.parse(`${line}]}`) as TanakhData, false);
      } else if (line === ']}') {
        closed = true;
      } else {
        const book = JSON.parse(line.endsWith(',') ? line.slice(0, -1) : line) as TanakhBook;
        await pause();          // parsing a book is a step of its own
        await t.addBook(book, pause, budgetMs, now, now());
      }
    }
    if (!t || !closed || t.verseCount !== t.meta.verses) throw new Error('The Tanakh index arrived incomplete');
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
