// Acceptance check 1: the engine reproduces the counts printed in the
// reference name packet ("How the name was checked", page 7).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Tanakh, type TanakhData } from '../src/lib/tanakh';
import { baseLetter } from '../src/lib/hebrew';

const data = JSON.parse(readFileSync('public/data/tanakh.json', 'utf8')) as TanakhData;
const t = new Tanakh(data);

describe('Tanakh index', () => {
  it('holds the 23,206 verse records the packet reports', () => {
    expect(t.verseCount).toBe(23206);
    expect(data.meta.verses).toBe(23206);
    expect(data.books).toHaveLength(39);
  });

  it('is the CC-BY-SA Miqra according to the Masorah edition', () => {
    expect(data.meta.edition).toBe('Miqra according to the Masorah');
    expect(data.meta.license).toBe('CC-BY-SA');
  });

  it('contains only Hebrew letters and single spaces', () => {
    for (let id = 0; id < t.verseCount; id += 97) {
      expect(t.ref(id).text).toMatch(/^[\u05D0-\u05EA]+( [\u05D0-\u05EA]+)*$/);
    }
  });
});

describe('reference packet counts', () => {
  it.each([
    ['ציון', 108],
    ['חזקיהו', 66],
    ['יחזקיהו', 36],
    ['חזקיה', 8],
    ['אברהם', 128],
  ])('%s appears as a separate word in %i verses', (word, verses) => {
    expect(t.word(word)).toHaveLength(verses);
  });

  it('finds no verse with the full phrase בן ציון', () => {
    expect(t.phrase(['בן', 'ציון'])).toHaveLength(0);
  });

  it('finds 2 verses with בני ציון', () => {
    const hits = t.phrase(['בני', 'ציון']);
    expect(hits).toHaveLength(2);
    expect(hits.map(id => t.ref(id).ref)).toEqual(['Psalms 149:2', 'Lamentations 4:2']);
  });

  it('finds the prefixed form the packet cites at Joel 2:23', () => {
    const forms = t.prefixed('בני');
    const uvnei = forms.find(f => f.form === 'ובני');
    expect(uvnei).toBeDefined();
    const joel = t.phrase(['ובני', 'ציון']).map(id => t.ref(id).ref);
    expect(joel).toContain('Joel 2:23');
  });
});

describe('references and neighbours', () => {
  it('builds Sefaria references', () => {
    const first = t.ref(0);
    expect(first.ref).toBe('Genesis 1:1');
    expect(first.url).toBe('Genesis.1.1');
    expect(first.text.startsWith('בראשית ברא')).toBe(true);
  });

  it('finds Avraham and Tzion in neighbouring verses of Isaiah 51', () => {
    const { adjacent } = t.together(t.word('אברהם'), t.word('ציון'));
    const refs = adjacent.map(([a, b]) => t.spanRef(a, b).ref);
    expect(refs).toContain('Isaiah 51:2-3');
  });

  it('finds Chizkiyahu and Tzion in one verse of Jeremiah 26', () => {
    const { same } = t.together(t.word('חזקיהו'), t.word('ציון'));
    expect(same.map(id => t.ref(id).ref)).toContain('Jeremiah 26:18');
  });

  it('lists verses that open and close like a name', () => {
    const ids = t.nameVerses('רחל');
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const text = t.ref(id).text;
      expect(text[0]).toBe('ר');
      expect(baseLetter(text[text.length - 1])).toBe('ל');
    }
  });

  it('counts by book', () => {
    const counts = t.byBook(t.word('ציון'));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(108);
    expect(counts[t.bookNames.findIndex(b => b.en === 'Genesis')]).toBe(0);
  });
});
