// The Hebrew calendar, computed on this device with Hebcal (open source).
// Nothing here is sent anywhere: a birth date never leaves the browser.
import { HDate, HebrewCalendar, Locale, months } from '@hebcal/core';
import { MAX_YEAR, MIN_YEAR } from './years';

export interface BirthInput {
  year: number; month: number; day: number;  // civil date
  afterSunset: boolean;                      // born after sunset -> next Hebrew day
  israel: boolean;                           // Israel or diaspora reading cycle
}

export interface Reading {
  names: string[];        // English parsha names as Hebcal spells them
  he: string;             // Hebrew, without vowels
  en: string;             // "Vayakhel-Pekudei"
  shabbat: Date;          // the Shabbat it is read
  festival: boolean;      // a festival reading replaces the weekly portion
}

export interface HebrewBirth {
  hdate: HDate;
  en: string;             // "17 Adar 5750"
  he: string;             // "י״ז אדר תש״נ"
  weekdayEn: string;
  weekdayHe: string;
  holidays: { en: string; he: string }[];
  reading: Reading;       // the Shabbat of the birth week
  portion: Reading;       // the weekly portion itself (skips festival Shabbatot)
  leapYear: boolean;
}

const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbat'];
const WEEKDAYS_HE = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת'];
const HE = 'he-x-NoNikud';

export { MAX_YEAR, MIN_YEAR };

export function toHDate(b: BirthInput): HDate {
  if (!Number.isInteger(b.year) || b.year < MIN_YEAR || b.year > MAX_YEAR) throw new Error(`Enter a year between ${MIN_YEAR} and ${MAX_YEAR}`);
  const civil = new Date(2000, b.month - 1, b.day);
  civil.setFullYear(b.year, b.month - 1, b.day); // the constructor reads years 0 to 99 as 1900 to 1999
  if (Number.isNaN(civil.getTime()) || civil.getMonth() !== b.month - 1) throw new Error('That date does not exist');
  const hd = new HDate(civil);
  return b.afterSunset ? hd.next() : hd;
}

function readingFor(shabbat: HDate, israel: boolean): Reading {
  const sedra = HebrewCalendar.getSedra(shabbat.getFullYear(), israel);
  const r = sedra.lookup(shabbat);
  const names = r.parsha;
  return {
    names,
    en: names.join('-'),
    he: names.map(n => Locale.gettext(n, HE)).join('־'),
    shabbat: shabbat.greg(),
    festival: r.chag,
  };
}

/** The Shabbat on or after a Hebrew date. */
const shabbatOf = (hd: HDate): HDate => hd.onOrAfter(6);

export function hebrewBirth(b: BirthInput): HebrewBirth {
  const hd = toHDate(b);
  const reading = readingFor(shabbatOf(hd), b.israel);
  let portion = reading;
  let s = shabbatOf(hd);
  for (let i = 0; portion.festival && i < 6; i++) {
    s = new HDate(s.abs() + 7);
    portion = readingFor(s, b.israel);
  }
  const holidays = (HebrewCalendar.getHolidaysOnDate(hd, b.israel) ?? []).map(e => ({ en: e.render('en'), he: e.render(HE) }));
  return {
    hdate: hd,
    en: `${hd.getDate()} ${hd.getMonthName()} ${hd.getFullYear()}`,
    he: hd.renderGematriya(true),
    weekdayEn: WEEKDAYS_EN[hd.getDay()],
    weekdayHe: WEEKDAYS_HE[hd.getDay()],
    holidays,
    reading,
    portion,
    leapYear: hd.isLeapYear(),
  };
}

export interface Anniversary { hebrewYear: number; date: Date; he: string; en: string; age: number }

/** The Hebrew birthday in coming years, by the rules Hebcal uses for Adar and short months. */
export function upcomingBirthdays(birth: HDate, count: number, from: Date = new Date()): Anniversary[] {
  const out: Anniversary[] = [];
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const first = Math.max(new HDate(from).getFullYear(), birth.getFullYear() + 1);
  for (let y = first; out.length < count && y < first + count + 2; y++) {
    const hd = HebrewCalendar.getBirthdayOrAnniversary(y, birth);
    if (!hd) continue;
    const date = hd.greg();
    if (date.getTime() < today) continue;
    out.push({ hebrewYear: y, date, he: hd.renderGematriya(true), en: `${hd.getDate()} ${hd.getMonthName()} ${y}`, age: y - birth.getFullYear() });
  }
  return out;
}

/** The day a child reaches the age of mitzvot: 13 Hebrew years for a boy, 12 for a girl. */
export function mitzvahDate(birth: HDate, kind: 'bar' | 'bat', israel: boolean): { date: Date; en: string; he: string; reading: Reading } | null {
  const year = birth.getFullYear() + (kind === 'bar' ? 13 : 12);
  const hd = HebrewCalendar.getBirthdayOrAnniversary(year, birth);
  if (!hd) return null;
  let s = shabbatOf(hd);
  let reading = readingFor(s, israel);
  for (let i = 0; reading.festival && i < 6; i++) { s = new HDate(s.abs() + 7); reading = readingFor(s, israel); }
  return { date: hd.greg(), en: `${hd.getDate()} ${hd.getMonthName()} ${year}`, he: hd.renderGematriya(true), reading };
}

export function today(israel: boolean, now: Date = new Date()): { en: string; he: string; reading: Reading } {
  const hd = new HDate(now);
  return { en: `${hd.getDate()} ${hd.getMonthName()} ${hd.getFullYear()}`, he: hd.renderGematriya(true), reading: readingFor(shabbatOf(hd), israel) };
}

export const isAdar = (hd: HDate): boolean => hd.getMonth() === months.ADAR_I || hd.getMonth() === months.ADAR_II;

// ───────────────────────── iCalendar export ─────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
const icsDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export interface IcsEvent { uid: string; date: Date; title: string; description?: string }

/** A short fingerprint of a text. The same text always gives the same one; the text cannot be read back from it. */
function fingerprint(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Calendar events for a person's coming Hebrew birthdays. Each event's ID is made
 * from the person (name and Hebrew birth date) and the Hebrew year, never from its
 * place in the list: two people born the same day stay apart, and saving the same
 * study again next year updates the events a calendar already holds.
 */
export function birthdayEvents(label: string, fullName: string, birth: HDate, list: Anniversary[]): IcsEvent[] {
  const person = fingerprint(`${fullName}|${birth.getFullYear()}-${birth.getMonth()}-${birth.getDate()}`);
  return list.map(a => ({
    uid: `birthday-${a.hebrewYear}-${person}@toldot-shem`,
    date: a.date,
    title: `Hebrew birthday: ${label}`,
    description: `${a.en}. Turning ${a.age} by the Hebrew calendar. Computed with Hebcal.`,
  }));
}

/** All-day events as an .ics file any calendar app can import. */
export function makeIcs(events: IcsEvent[], stamp: Date = new Date()): string {
  const dtstamp = `${icsDate(stamp)}T${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Toldot Shem//Hebrew birthday//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const next = new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate() + 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.date)}`,
      `DTEND;VALUE=DATE:${icsDate(next)}`,
      `SUMMARY:${icsEscape(e.title)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
    lines.push('TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
