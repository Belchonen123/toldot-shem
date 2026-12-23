// The Tanakh data arrives as one file. On a slow phone, parsing 2.8 MB in one go
// freezes the page for a fifth of a second, so the file is written one book to a
// line and read as it downloads. These checks hold that arrangement in place.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { linesOf } from '../src/lib/stream';
import { Tanakh, type TanakhData } from '../src/lib/tanakh';
import { breathe } from '../src/lib/yield';
import { group, plural } from '../src/ui/format';

const raw = readFileSync('public/data/tanakh.json');
const text = raw.toString('utf8');
const data = JSON.parse(text) as TanakhData;

async function* fileLines(): AsyncGenerator<string> { for (const line of text.split('\n')) yield line; }

/** A response whose body comes in pieces of the given sizes, cut wherever they fall. */
function inPieces(bytes: Uint8Array, size: (i: number) => number): Response {
  let at = 0, i = 0;
  return new Response(new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= bytes.length) { controller.close(); return; }
      const n = Math.max(1, size(i++));
      controller.enqueue(bytes.subarray(at, at + n));
      at += n;
    },
  }));
}

describe('the data file', () => {
  it('is ordinary JSON and also one book to a line', () => {
    const lines = text.split('\n').filter(Boolean);
    expect(lines[0].endsWith('"books":[')).toBe(true);
    expect(lines[lines.length - 1]).toBe(']}');
    expect(lines).toHaveLength(39 + 2);
    expect(JSON.parse(lines[1].replace(/,$/, '')).en).toBe('Genesis');
    // No line is so long that parsing it could hold a slow phone for more than a moment.
    expect(Math.max(...lines.map(l => l.length))).toBeLessThan(260_000);
  });
});

describe('reading it as it arrives', () => {
  it('builds the same index from the stream as from the whole file', async () => {
    const whole = new Tanakh(data);
    let pauses = 0;
    const streamed = await Tanakh.stream(fileLines(), async () => { pauses++; }, 6);
    expect(streamed.verseCount).toBe(23206);
    expect(streamed.distinctWords).toBe(whole.distinctWords);
    expect(streamed.meta).toEqual(whole.meta);
    expect(streamed.bookNames).toEqual(whole.bookNames);
    for (const w of ['ציון', 'חזקיהו', 'אברהם', 'רחל']) expect(streamed.word(w)).toEqual(whole.word(w));
    expect(streamed.word('ציון')).toHaveLength(108);
    expect(streamed.ref(23205)).toEqual(whole.ref(23205));
    expect(pauses).toBeGreaterThanOrEqual(39);   // the page is handed back at least once a book
  });

  it('refuses a file that stops early', async () => {
    async function* cut(): AsyncGenerator<string> { let n = 0; for await (const l of fileLines()) { if (n++ > 20) return; yield l; } }
    await expect(Tanakh.stream(cut(), async () => undefined)).rejects.toThrow(/incomplete/i);
  });

  it('splits lines correctly however the bytes are cut, even inside a Hebrew letter', async () => {
    const sample = new TextEncoder().encode('{"a":1}\nשלום עולם\n\nלבן,\n]}');
    for (const size of [1, 2, 3, 5, 7, 1000]) {
      const got: string[] = [];
      for await (const line of linesOf(inPieces(sample, () => size))) got.push(line);
      expect(got).toEqual(['{"a":1}', 'שלום עולם', '', 'לבן,', ']}']);
    }
  });

  it('reads the real file through a stream cut at odd sizes', async () => {
    const t = await Tanakh.stream(linesOf(inPieces(raw, i => 30_011 + (i % 7) * 1_013)), async () => undefined);
    expect(t.verseCount).toBe(23206);
    expect(t.word('אברהם')).toHaveLength(128);
  });
});

describe('small things that used to cost a slow phone time', () => {
  it('groups thousands without asking the browser for a number formatter', () => {
    expect(group(0)).toBe('0');
    expect(group(999)).toBe('999');
    expect(group(1000)).toBe('1,000');
    expect(group(23206)).toBe('23,206');
    expect(group(306523)).toBe('306,523');
    expect(group(1234567)).toBe('1,234,567');
    for (const n of [7, 108, 5846, 23206, 306523]) expect(group(n)).toBe(n.toLocaleString('en'));
    expect(plural(1, 'verse')).toBe('1 verse');
    expect(plural(23206, 'verse')).toBe('23,206 verses');
  });

  it('hands the thread back and returns', async () => {
    let after = false;
    const p = breathe().then(() => { after = true; });
    expect(after).toBe(false);
    await p;
    expect(after).toBe(true);
  });
});
