// Acceptance check 3: licences, the calendar and the Zohar tables behave.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyLicense, mayDisplay, needsAttribution } from '../src/lib/license';
import { birthdayEvents, hebrewBirth, makeIcs, mitzvahDate, toHDate, upcomingBirthdays } from '../src/lib/calendar';
import { ZOHAR_LETTERS, zoharForParsha, zoharLetter, type ZoharSection } from '../src/lib/zohar';
import { LETTERS } from '../src/lib/hebrew';
import { parseTopic, refToUrl } from '../src/lib/sefaria';

describe('licence gate', () => {
  it.each([
    ['Public Domain', 'open'], ['CC0', 'open'],
    ['CC-BY', 'attribution'], ['CC-BY-SA', 'attribution'],
    ['CC-BY-NC', 'noncommercial'], ['CC-BY-NC-SA', 'noncommercial'],
    ['unknown', 'link-only'], ['Copyright: JPS', 'link-only'], ['', 'link-only'], [undefined, 'link-only'],
  ])('%s is %s', (license, cls) => {
    expect(classifyLicense(license as string | undefined)).toBe(cls);
  });

  it('never shows an edition whose licence is unknown', () => {
    expect(mayDisplay('unknown', { commercial: false })).toBe(false);
    expect(mayDisplay(undefined, { commercial: false })).toBe(false);
  });

  it('shows non-commercial editions only in a free build', () => {
    expect(mayDisplay('CC-BY-NC', { commercial: false })).toBe(true);
    expect(mayDisplay('CC-BY-NC', { commercial: true })).toBe(false);
    expect(mayDisplay('Public Domain', { commercial: true })).toBe(true);
  });

  it('knows which editions need a credit line', () => {
    expect(needsAttribution('CC-BY-SA')).toBe(true);
    expect(needsAttribution('CC0')).toBe(false);
  });
});

describe('Hebrew calendar (Hebcal)', () => {
  it('converts a civil date', () => {
    const b = hebrewBirth({ year: 2026, month: 12, day: 22, afterSunset: false, israel: false });
    expect(b.en).toBe('12 Tevet 5787');
    expect(b.reading.en).toBe('Vayechi');
    expect(b.reading.festival).toBe(false);
    expect(b.weekdayEn).toBe('Tuesday');
  });

  it('moves to the next Hebrew day after sunset', () => {
    const b = hebrewBirth({ year: 2026, month: 12, day: 22, afterSunset: true, israel: false });
    expect(b.en).toBe('13 Tevet 5787');
  });

  it('finds the weekly portion past a festival Shabbat', () => {
    const b = hebrewBirth({ year: 1990, month: 9, day: 26, afterSunset: false, israel: false });
    expect(b.en).toBe('7 Tishrei 5751');
    expect(b.reading.festival).toBe(true);
    expect(b.portion.festival).toBe(false);
  });

  it('names a holiday that falls on the day', () => {
    const b = hebrewBirth({ year: 2026, month: 12, day: 5, afterSunset: false, israel: false });
    expect(b.holidays.some(h => /Chanukah/.test(h.en))).toBe(true);
  });

  it('rejects a date that does not exist', () => {
    expect(() => toHDate({ year: 2025, month: 2, day: 30, afterSunset: false, israel: false })).toThrow();
  });

  it('refuses years the calendar cannot mean, and never shifts a short year by 1900', () => {
    const at = (year: number) => () => toHDate({ year, month: 3, day: 14, afterSunset: false, israel: false });
    expect(at(50)).toThrow(/between 1800 and 2200/);
    expect(at(5)).toThrow();
    expect(at(1799)).toThrow();
    expect(at(2201)).toThrow();
    expect(at(1800)().getFullYear()).toBe(5560);
    expect(at(2200)().getFullYear()).toBe(5960);
  });

  it('lists birthdays for a date still in the future', () => {
    const birth = toHDate({ year: 2040, month: 6, day: 1, afterSunset: false, israel: false });
    const list = upcomingBirthdays(birth, 10, new Date(2026, 11, 22));
    expect(list).toHaveLength(10);
    expect(list[0].age).toBe(1);
    expect(list[0].date.getFullYear()).toBe(2041);
  });

  it('lists coming Hebrew birthdays in order', () => {
    const birth = toHDate({ year: 1990, month: 3, day: 14, afterSunset: false, israel: false });
    const list = upcomingBirthdays(birth, 5, new Date(2026, 11, 22));
    expect(list).toHaveLength(5);
    expect(list[0].date.getFullYear()).toBe(2027);
    expect(list[0].age).toBe(37);
    for (let i = 1; i < list.length; i++) expect(list[i].date.getTime()).toBeGreaterThan(list[i - 1].date.getTime());
  });

  it('computes the age of mitzvot', () => {
    const birth = toHDate({ year: 2014, month: 3, day: 14, afterSunset: false, israel: false });
    const bar = mitzvahDate(birth, 'bar', false);
    const bat = mitzvahDate(birth, 'bat', false);
    expect(bar?.date.getFullYear()).toBe(2027);
    expect(bat?.date.getFullYear()).toBe(2026);
    expect(bar?.reading.festival).toBe(false);
  });

  it('writes a valid iCalendar file', () => {
    const ics = makeIcs([{ uid: 'birthday-5787-abc@toldot-shem', date: new Date(2027, 2, 26), title: 'Hebrew birthday; 17 Adar II', description: 'a, b' }], new Date(2026, 11, 22, 10, 0, 0));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('\r\nUID:birthday-5787-abc@toldot-shem\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270326');
    expect(ics).toContain('DTEND;VALUE=DATE:20270327');
    expect(ics).toContain('SUMMARY:Hebrew birthday\\; 17 Adar II');
    expect(ics).toContain('DESCRIPTION:a\\, b');
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
  });
});

describe('calendar event IDs', () => {
  const birth = toHDate({ year: 1990, month: 3, day: 14, afterSunset: false, israel: false });
  const uids = (events: { uid: string }[]) => events.map(e => e.uid);

  it('gives two people born the same day different events', () => {
    const list = upcomingBirthdays(birth, 10, new Date(2026, 11, 22));
    const a = uids(birthdayEvents('Moshe', 'משה בן עמרם', birth, list));
    const b = uids(birthdayEvents('David', 'דוד בן ישי', birth, list));
    expect(a).toHaveLength(10);
    expect(new Set([...a, ...b]).size).toBe(20);
  });

  it('keeps a birthday’s ID when the same study is saved again in a later year', () => {
    const now = birthdayEvents('Moshe', 'משה בן עמרם', birth, upcomingBirthdays(birth, 10, new Date(2026, 11, 22)));
    const later = birthdayEvents('Moshe', 'משה בן עמרם', birth, upcomingBirthdays(birth, 10, new Date(2029, 5, 1)));
    // The list has moved on three years, so the same birthday sits at another place in it.
    const shared = later.filter(e => now.some(n => n.date.getTime() === e.date.getTime()));
    expect(shared.length).toBeGreaterThanOrEqual(7);
    for (const e of shared) expect(now.find(n => n.date.getTime() === e.date.getTime())?.uid).toBe(e.uid);
    expect(later[0].uid).not.toBe(now[0].uid);
  });

  it('tells apart two people of one name born on different days', () => {
    const other = toHDate({ year: 1991, month: 3, day: 14, afterSunset: false, israel: false });
    const a = uids(birthdayEvents('Moshe', 'משה', birth, upcomingBirthdays(birth, 5, new Date(2026, 11, 22))));
    const b = uids(birthdayEvents('Moshe', 'משה', other, upcomingBirthdays(other, 5, new Date(2026, 11, 22))));
    expect(new Set([...a, ...b]).size).toBe(10);
  });

  it('writes IDs a calendar can hold: plain characters, no name in them', () => {
    const events = birthdayEvents('Moshe', 'משה בן עמרם', birth, upcomingBirthdays(birth, 3, new Date(2026, 11, 22)));
    for (const e of events) expect(e.uid).toMatch(/^birthday-\d{4}-[0-9a-z]+@toldot-shem$/);
    expect(new Set(uids(events)).size).toBe(3);
  });
});

describe('Zohar tables', () => {
  it('has a passage for all 22 letters, inside Introduction 6:23-38', () => {
    expect(ZOHAR_LETTERS.map(z => z.letter)).toEqual(LETTERS.map(l => l.letter));
    for (const z of ZOHAR_LETTERS) {
      expect(z.refs.length).toBeGreaterThan(0);
      for (const r of z.refs) {
        const n = Number(/^Zohar, Introduction 6:(\d+)$/.exec(r)?.[1]);
        expect(n).toBeGreaterThanOrEqual(23);
        expect(n).toBeLessThanOrEqual(38);
      }
    }
  });

  it('resolves final letters to their base letter', () => {
    expect(zoharLetter('ם')?.letter).toBe('מ');
    expect(zoharLetter('ץ')?.letter).toBe('צ');
    expect(zoharLetter('a')).toBeUndefined();
  });

  const sections = (JSON.parse(readFileSync('public/data/zohar-sections.json', 'utf8')) as { sections: ZoharSection[] }).sections;
  const PORTIONS = ['Bereshit', 'Noach', 'Lech-Lecha', 'Vayera', 'Chayei Sara', 'Toldot', 'Vayetzei', 'Vayishlach', 'Vayeshev', 'Miketz', 'Vayigash', 'Vayechi',
    'Shemot', 'Vaera', 'Bo', 'Beshalach', 'Yitro', 'Mishpatim', 'Terumah', 'Tetzaveh', 'Ki Tisa', 'Vayakhel', 'Pekudei',
    'Vayikra', 'Tzav', 'Shmini', 'Tazria', 'Metzora', 'Achrei Mot', 'Kedoshim', 'Emor', 'Behar', 'Bechukotai',
    'Bamidbar', 'Nasso', "Beha'alotcha", "Sh'lach", 'Korach', 'Chukat', 'Balak', 'Pinchas', 'Matot', 'Masei',
    'Devarim', 'Vaetchanan', 'Eikev', "Re'eh", 'Shoftim', 'Ki Teitzei', 'Ki Tavo', 'Nitzavim', 'Vayeilech', "Ha'azinu", 'Vezot Haberakhah'];

  it('maps Hebcal portion names to Zohar sections', () => {
    expect(zoharForParsha(sections, 'Lech-Lecha')?.en).toBe('Lech Lecha');
    expect(zoharForParsha(sections, "Ha'azinu")?.en).toBe("Ha'Azinu");
    expect(zoharForParsha(sections, "Beha'alotcha")?.en).toBe("Beha'alotcha");
    const missing = PORTIONS.filter(p => !zoharForParsha(sections, p));
    expect(missing).toEqual(['Masei', 'Devarim', "Re'eh", 'Ki Tavo', 'Nitzavim', 'Vezot Haberakhah']);
  });
});

describe('Sefaria helpers', () => {
  it('writes references the way Sefaria URLs do', () => {
    expect(refToUrl('Zohar, Introduction 6:23')).toBe('Zohar,_Introduction_6.23');
    expect(refToUrl('II Kings 18:13-16')).toBe('II_Kings_18.13-16');
  });

  it('reads a topic record', () => {
    const topic = parseTopic({
      slug: 'hezekiah',
      primaryTitle: { en: 'Hezekiah', he: 'חזקיה' },
      titles: [{ text: 'Hezekiah', lang: 'en', primary: true }, { text: 'חזקיה', lang: 'he', primary: true }, { text: 'יחזקיהו', lang: 'he' }],
      subclass: 'person',
      numSources: 133,
      links: {
        'child-of': { links: [{ topic: 'ahaz', title: { en: 'Ahaz', he: 'אחז' } }] },
        'parent-of': { links: [{ topic: 'menasseh-(king-of-judah)', title: { en: 'Menasseh', he: 'מנשה' } }] },
        'has-gender': { links: [{ topic: 'male' }] },
      },
    });
    expect(topic.isPerson).toBe(true);
    expect(topic.gender).toBe('m');
    expect(topic.parents[0].slug).toBe('ahaz');
    expect(topic.children[0].en).toBe('Menasseh');
    expect(topic.heTitles).toEqual(['חזקיה', 'יחזקיהו']);
  });
});
