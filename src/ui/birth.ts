// The day of birth: Hebrew date, the week's portion, the Zohar on it, and the
// Hebrew birthday in coming years. Loaded only when a date was given, because
// it brings the calendar library with it.
import { hebrewBirth, makeIcs, mitzvahDate, upcomingBirthdays, type BirthInput } from '../lib/calendar';
import type { Study } from '../lib/study';
import { zoharForParsha, type ZoharSection } from '../lib/zohar';
import { el, formatDate, he, link } from './dom';
import { sourceBlock } from './source';

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  a.hidden = true;
  document.body.appendChild(a);
  a.click();
  // Firefox and Safari read the file after the click returns, so both stay for a minute.
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60_000);
}

export function birthSection(study: Study, birth: BirthInput, sections: ZoharSection[]): HTMLElement {
  let b;
  try { b = hebrewBirth(birth); }
  catch (e) {
    return el('section', { id: 'birth' }, el('h2', null, 'The day of birth'),
      el('p', { class: 'failed' }, e instanceof Error ? e.message : 'That date could not be read.'));
  }
  const civil = new Date(birth.year, birth.month - 1, birth.day);
  const portion = b.portion;
  const zoharParts = portion.names.map(name => ({ name, section: zoharForParsha(sections, name) }));
  const birthdays = upcomingBirthdays(b.hdate, 10);
  // Only a parent's name says son or daughter; without one, both ages are given.
  const kinds: ('bar' | 'bat')[] = study.input.link === 'bat' ? ['bat'] : study.input.link === 'ben' ? ['bar'] : ['bat', 'bar'];
  const mitzvot = kinds.flatMap(kind => { const m = mitzvahDate(b.hdate, kind, birth.israel); return m ? [{ kind, m }] : []; });
  const label = study.input.english || study.full;

  const saveCalendar = () => {
    const events = birthdays.map(a => ({
      date: a.date,
      title: `Hebrew birthday: ${label}`,
      description: `${a.en}. Turning ${a.age} by the Hebrew calendar. Computed with Hebcal.`,
    }));
    download('hebrew-birthday.ics', makeIcs(events), 'text/calendar');
  };

  return el('section', { id: 'birth', class: 'birth' },
    el('p', { class: 'kicker' }, 'The calendar'),
    el('h2', null, 'The day of birth'),
    he('p', { class: 'whole-name' }, `${b.weekdayHe}, ${b.he}`),
    el('p', null,
      birth.afterSunset
        ? `After sunset on ${formatDate(civil)}, the Hebrew date was already the next day’s: ${b.weekdayEn}, ${b.en}`
        : `${formatDate(civil)} was ${b.en}`,
      b.holidays.length ? `, ${b.holidays.map(h => h.en).join(', ')}.` : '.',
      birth.afterSunset ? ' The Hebrew day begins at sunset.' : ' If the birth was after sunset, the Hebrew date is one day later; change that on the first page.'),
    el('h3', null, 'The Torah portion of that week'),
    el('p', null,
      b.reading.festival
        ? `The Shabbat of that week was ${b.reading.en}, when a festival reading takes the place of the weekly portion. The cycle resumed with `
        : `The portion read on the Shabbat of that week (${formatDate(b.reading.shabbat)}) was `,
      el('strong', null, portion.en), ' (', he('span', null, portion.he), '), by the ', birth.israel ? 'Israel' : 'diaspora', ' cycle.'),
    el('h3', null, 'The Zohar on that portion'),
    el('p', null, 'The Zohar is arranged by the weekly portions, so a week of the year has a place in it. This is how that section opens.'),
    zoharParts.map(p => p.section
      ? sourceBlock(`Zohar, ${p.section.en} 1`, { open: true, maxSegments: 2 })
      : el('p', { class: 'none' }, `The Zohar as Sefaria arranges it has no section for ${p.name}. `, link('https://www.sefaria.org/Zohar', 'Browse the Zohar on Sefaria'), '.')),
    birthdays.length
      ? [
        el('h3', null, 'The Hebrew birthday in coming years'),
        el('table', { class: 'dates' },
          el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'Hebrew date'), el('th', { scope: 'col' }, 'Falls on'), el('th', { scope: 'col' }, 'Age'))),
          el('tbody', null, birthdays.map(a => el('tr', null,
            el('th', { scope: 'row' }, he('span', null, a.he)), el('td', null, formatDate(a.date)), el('td', null, a.age))))),
        el('p', null, el('button', { type: 'button', class: 'quiet-button', onclick: saveCalendar }, 'Save these dates as a calendar file'),
          el('span', { class: 'fine' }, ' Opens in Google Calendar, Apple Calendar or Outlook.')),
      ]
      : null,
    mitzvot.map(({ kind, m }) => el('p', null,
      `The ${kind === 'bat' ? 'twelfth' : 'thirteenth'} Hebrew birthday, the age of mitzvot for a ${kind === 'bat' ? 'girl' : 'boy'}, `,
      m.date.getTime() < Date.now() ? 'fell on ' : 'falls on ',
      el('strong', null, formatDate(m.date)), ` (${m.en}). The portion of that week: ${m.reading.en}.`)),
    el('p', { class: 'fine' },
      'Dates are computed on this device with Hebcal, an open-source Hebrew calendar. A birthday in Adar, or on the 30th of a month that is sometimes short, follows Hebcal’s published rules; communities differ, so check with your rav before fixing a date for a celebration. The birth date is not sent anywhere.'),
  );
}
