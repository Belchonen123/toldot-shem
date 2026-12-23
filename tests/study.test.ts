// Acceptance check 2: a full name with a patronymic is split, counted and
// cross-referenced the way the reference packet does it. The name here is a
// common one built from the packet's words; it is nobody's in particular.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Tanakh, type TanakhData } from '../src/lib/tanakh';
import { buildStudy, cleanInput, fullName, layoutName, mitzvahKinds, rankNameVerses } from '../src/lib/study';

const t = new Tanakh(JSON.parse(readFileSync('public/data/tanakh.json', 'utf8')) as TanakhData);
const study = buildStudy(t, { given: 'בֶּן צִיּוֹן', parent: 'אברהם', link: 'ben', english: 'Ben Tzion ben Avraham' });
const kings = buildStudy(t, { given: 'חזקיהו', parent: 'ציון', link: 'ben' });

describe('a name with a patronymic', () => {
  it('writes the whole name', () => {
    expect(study.full).toBe('בן ציון בן אברהם');
  });

  it('studies the phrase, then each word, and skips the joining words', () => {
    expect(study.units.map(u => u.label)).toEqual(['בן ציון', 'ציון', 'אברהם']);
    expect(study.units.map(u => u.role)).toEqual(['given', 'given', 'parent']);
  });

  it('matches the packet: phrase 0, plural 2, words 108 / 66 / 128, patronymic 0', () => {
    const [phrase, tzion, avraham] = study.units;
    const chizkiyahu = kings.units[0];
    expect(phrase.verses).toHaveLength(0);
    expect(phrase.plural?.label).toBe('בני ציון');
    expect(phrase.plural?.verses).toHaveLength(2);
    expect(tzion.verses).toHaveLength(108);
    expect(chizkiyahu.verses).toHaveLength(66);
    expect(avraham.verses).toHaveLength(128);
    expect(study.patronymic?.verses).toHaveLength(0);
  });

  it('finds where each word first stands', () => {
    const [, tzion, avraham] = study.units;
    const chizkiyahu = kings.units[0];
    expect(avraham.first?.ref).toBe('Genesis 17:5');
    expect(tzion.first?.ref).toBe('II Samuel 5:7');
    expect(chizkiyahu.first?.ref).toBe('II Kings 16:20');
  });

  it('finds where the words meet', () => {
    const at = (s: typeof study, a: string, b: string) => s.meetings.find(m => m.a === a && m.b === b);
    const tzionAvraham = at(study, 'ציון', 'אברהם');
    expect(tzionAvraham?.adjacent.map(([x, y]) => t.spanRef(x, y).ref)).toContain('Isaiah 51:2-3');
    const tzionChizkiyahu = at(kings, 'חזקיהו', 'ציון');
    expect(tzionChizkiyahu?.same.map(id => t.ref(id).ref)).toContain('Jeremiah 26:18');
  });

  it('adds up the letters', () => {
    expect(study.gematria.given).toBe(208);
    expect(study.gematria.parent).toBe(248);
    expect(study.gematria.total).toBe(208 + 248);
    expect(kings.gematria.given).toBe(136);
  });

  it('lays the letters out by role', () => {
    const roles = study.letters.filter(l => l.role !== 'space').map(l => l.role);
    expect(roles.filter(r => r === 'given')).toHaveLength(6);
    expect(roles.filter(r => r === 'link')).toHaveLength(2);
    expect(roles.filter(r => r === 'parent')).toHaveLength(5);
  });

  it('offers verses that open with ב and close with ן', () => {
    expect(study.nameVerses.length).toBeGreaterThan(0);
    const ranked = rankNameVerses(t, study.nameVerses, ['בן', 'ציון']);
    expect(ranked[0].text.startsWith('ב')).toBe(true);
    expect(ranked[0].text.endsWith('ן')).toBe(true);
    const firstPlain = ranked.findIndex(v => !v.text.split(' ').includes('ציון'));
    expect(ranked.slice(0, firstPlain).every(v => v.text.split(' ').includes('ציון'))).toBe(true);
  });
});

describe('the cover needs no Tanakh', () => {
  it('lays a name out from the typed words alone, the same as the full study does', () => {
    const layout = layoutName({ given: 'בֶּן צִיּוֹן', parent: 'אברהם', link: 'ben', english: 'Ben Tzion ben Avraham' });
    expect(layout.full).toBe(study.full);
    expect(layout.letters).toEqual(study.letters);
    expect(layout.gematria).toEqual(study.gematria);
    expect(layout.input).toEqual(study.input);
  });
});

describe('input handling', () => {
  it('drops the link word when there is no parent, but remembers a daughter', () => {
    const input = cleanInput({ given: 'רחל', parent: '', link: 'bat' });
    expect(input.link).toBe('');
    expect(fullName(input)).toBe('רחל');
    expect(layoutName(input).letters.some(l => l.role === 'link')).toBe(false);
    // The reader chose "daughter of", so the calendar answers for a daughter.
    expect(input.kin).toBe('bat');
    expect(mitzvahKinds(input.kin)).toEqual(['bat']);
  });

  it('does not take the form’s untouched "son of" as a choice when no parent is named', () => {
    const input = cleanInput({ given: 'משה', parent: '', link: 'ben' });
    expect(input.kin).toBe('');
    expect(mitzvahKinds(input.kin)).toEqual(['bat', 'bar']);
  });

  it('reads son or daughter from the name when a parent is given', () => {
    expect(cleanInput({ given: 'משה', parent: 'עמרם', link: 'ben' }).kin).toBe('ben');
    expect(cleanInput({ given: 'רחל', parent: 'לבן', link: 'bat' }).kin).toBe('bat');
    expect(mitzvahKinds('ben')).toEqual(['bar']);
    // A study that is cleaned twice keeps what it knew.
    const once = cleanInput({ given: 'רחל', parent: '', link: 'bat' });
    expect(cleanInput(once).kin).toBe('bat');
  });

  it('keeps only Hebrew letters', () => {
    expect(cleanInput({ given: ' Rachel רָחֵל! ' }).given).toBe('רחל');
  });

  it('handles a single name with no meetings', () => {
    const s = buildStudy(t, { given: 'רחל' });
    expect(s.units.map(u => u.label)).toEqual(['רחל']);
    expect(s.meetings).toHaveLength(0);
    expect(s.patronymic).toBeNull();
  });

  it('survives a name the Tanakh never uses', () => {
    const s = buildStudy(t, { given: 'זלמן' });
    expect(s.units[0].verses).toHaveLength(0);
    expect(s.units[0].first).toBeNull();
  });

  it('still studies a name that is only a joining word or one letter', () => {
    expect(buildStudy(t, { given: 'בן' }).units.map(u => u.label)).toEqual(['בן']);
    expect(buildStudy(t, { given: 'א' }).units.map(u => u.label)).toEqual(['א']);
    expect(buildStudy(t, { given: 'בן', parent: 'אברהם', link: 'ben' }).units.map(u => u.label)).toEqual(['אברהם']);
  });

  it('does not study a word twice', () => {
    const s = buildStudy(t, { given: 'אברהם', parent: 'אברהם', link: 'ben' });
    expect(s.units.map(u => u.label)).toEqual(['אברהם']);
  });
});
