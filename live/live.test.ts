// Live verification against Sefaria (npm run verify:live). Not part of the
// offline suite: it makes about twenty real requests, one at a time.
//
// It proves that the tables the app ships still agree with the library:
// every letter's paragraph in the Zohar really is about that letter, the
// editions carry the licences the app relies on, and Hebcal and Sefaria name
// the same portion this week.
import { describe, expect, it } from 'vitest';
import { today } from '../src/lib/calendar';
import { getText, getTopic, lookupName, search } from '../src/lib/sefaria';
import { ZOHAR_ENGLISH_EDITION, ZOHAR_LETTERS } from '../src/lib/zohar';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe('the Zohar on the letters', () => {
  it('every letter is named in the paragraph the app points to', async () => {
    const refs = [...new Set(ZOHAR_LETTERS.flatMap(z => z.refs))];
    const texts = new Map<string, string>();
    for (const ref of refs) {
      const t = await getText(ref, ZOHAR_ENGLISH_EDITION);
      expect(t.en?.versionTitle, ref).toBe(ZOHAR_ENGLISH_EDITION);
      expect(t.en?.license, ref).toBe('Public Domain');
      expect(t.en?.shown, ref).toBe(true);
      expect(t.he?.shown, `${ref}: the Aramaic edition's licence`).toBe(false);
      texts.set(ref, (t.en?.text ?? []).join(' '));
      await sleep(900);
    }
    for (const z of ZOHAR_LETTERS) {
      const joined = z.refs.map(r => texts.get(r) ?? '').join(' ').toLowerCase();
      expect(joined, `${z.letter} (${z.soncinoName}) in ${z.refs.join(', ')}`).toContain(z.soncinoName.toLowerCase());
    }
  }, 180_000);
});

describe('editions and licences the app relies on', () => {
  it('Tanakh verses come from the CC-BY-SA Masorah edition', async () => {
    const t = await getText('Jeremiah 26:18');
    expect(t.he?.versionTitle).toBe('Miqra according to the Masorah');
    expect(t.he?.license).toBe('CC-BY-SA');
    expect(t.he?.text.join(' ')).toContain('צִיּ');
    expect(t.en?.shown).toBe(true);
  }, 60_000);

  it('the custom of a verse for a name is in Rashi on Micah 6:9', async () => {
    const t = await getText('Rashi on Micah 6:9:4');
    expect(t.he?.shown).toBe(true);
    expect(t.he?.text.join(' ').replace(/[\u0591-\u05C7]/g, '')).toContain('שמתחיל ומסים שמו');
    expect(t.en?.text.join(' ')).toMatch(/verse beginning/);
  }, 60_000);
});

describe('names, people and search', () => {
  it('resolves a biblical name to a person and a parent', async () => {
    const matches = await lookupName('חזקיהו');
    expect(matches[0]).toMatchObject({ slug: 'hezekiah', type: 'PersonTopic' });
    const topic = await getTopic('hezekiah');
    expect(topic.isPerson).toBe(true);
    expect(topic.parents.map(p => p.slug)).toContain('ahaz');
    expect(topic.heTitles).toEqual(expect.arrayContaining(['חזקיהו', 'יחזקיהו', 'חזקיה']));
  }, 60_000);

  it('finds the Mishnah that names a Ben Tzion', async () => {
    const res = await search('בן ציון', 'Mishnah');
    expect(res.hits.map(h => h.ref)).toContain('Mishnah Eduyot 8:7');
  }, 60_000);

  it('finds the name in the Zohar', async () => {
    const res = await search('חזקיהו', 'Kabbalah/Zohar/Zohar');
    expect(res.hits.length).toBeGreaterThan(3);
    expect(res.hits.every(h => h.ref.startsWith('Zohar,'))).toBe(true);
  }, 60_000);
});

describe('the two calendars agree', () => {
  it('Hebcal and Sefaria name the same portion this week', async () => {
    const res = await fetch('https://www.sefaria.org/api/calendars?diaspora=1');
    const cal = (await res.json()) as { calendar_items: { title: { en: string }; displayValue: { en: string } }[] };
    const sefaria = cal.calendar_items.find(c => c.title.en === 'Parashat Hashavua')?.displayValue.en ?? '';
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
    expect(norm(today(false).reading.en)).toBe(norm(sefaria));
  }, 60_000);
});
