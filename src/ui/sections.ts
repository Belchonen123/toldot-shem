// The report sections that are not about a single word: the whole name, where
// the words meet, a verse for the name, the day of birth, and the method.
import { hebrewBirth, makeIcs, mitzvahDate, upcomingBirthdays, type BirthInput } from '../lib/calendar';
import { CONNECTORS, baseLetter, hebrewNumeral, letterInfo } from '../lib/hebrew';
import { COMMERCIAL, topicLink } from '../lib/sefaria';
import { rankNameVerses, type Study } from '../lib/study';
import type { Tanakh } from '../lib/tanakh';
import { zoharForParsha, type ZoharSection } from '../lib/zohar';
import { el, formatDate, he, link, plural, replace, type Child } from './dom';
import { sourceBlock } from './source';
import type { Ctx } from './unit';

// ───────────────────────── the whole name ─────────────────────────

export function wholeName(study: Study, t: Tanakh): HTMLElement {
  const { input, gematria: g } = study;
  const wordUnits = study.units.filter(u => u.kind === 'word');
  const letters = study.letters.filter(l => l.role === 'given').length;
  return el('section', { id: 'whole', class: 'whole' },
    el('p', { class: 'kicker' }, 'The name as written'),
    el('h2', null, input.english ? input.english : 'The whole name'),
    he('p', { class: 'whole-name' }, study.full),
    el('p', null,
      'This study takes the name apart and reads each word on its own: ',
      wordUnits.flatMap((u, i) => [i ? ', ' : '', el('a', { href: `#${u.key}`, class: 'jump' }, he('span', null, u.label))]),
      '. Joining words such as ', he('span', null, 'בן'), ' and ', he('span', null, 'בת'),
      ' are not counted by themselves; they stand in thousands of verses and would say nothing about this name.'),
    study.patronymic
      ? [
        el('p', null,
          'The full name with the parent’s name, exactly as written, ',
          study.patronymic.verses.length === 0
            ? 'does not appear as a phrase anywhere in Tanakh. That is expected: it names one person.'
            : `appears as a phrase in ${plural(study.patronymic.verses.length, 'verse')} of Tanakh. The Tanakh names someone this way:`),
        study.patronymic.verses.slice(0, 3).map((id, i) => sourceBlock(t.ref(id).ref, { open: i === 0, mark: study.full.split(' ') })),
      ]
      : null,
    el('p', null,
      `The given name has ${plural(letters, 'letter')}. Read as numbers, its letters add up to ${g.given} (`,
      he('span', null, hebrewNumeral(g.given)), ')',
      input.parent ? [`; with the parent’s name, ${g.total} (`, he('span', null, hebrewNumeral(g.total)), ').'] : '.',
      ' This is arithmetic on the spelling. The readings of the letters themselves are above, from the Zohar.'),
  );
}

// ───────────────────────── where the words meet ─────────────────────────

function relationLine(ctx: Ctx): Child[] {
  const people = [...ctx.resolved].filter(([, t]) => t.isPerson);
  const out: Child[] = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const [, a] = people[i], [, b] = people[j];
      const rel = ctx.lineage.relation(a.slug, b.slug);
      const A = link(topicLink(a.slug), a.en), B = link(topicLink(b.slug), b.en);
      if (rel.kind === 'descends' && rel.generations === 1) {
        const [child, parent] = rel.of === 'second' ? [A, B] : [B, A];
        out.push(el('p', null, child, ' is a child of ', parent, ' in Sefaria’s record.'));
      } else if (rel.kind === 'descends') {
        const [desc, anc] = rel.of === 'second' ? [A, B] : [B, A];
        const through = rel.path.slice(1, -1).map(s => ctx.lineage.name(s).en);
        out.push(el('p', null, desc, ` descends from `, anc, `: ${plural(rel.generations, 'generation')} apart in the line Sefaria records`,
          through.length ? ` (through ${through.slice(-4).reverse().join(', ')}${through.length > 4 ? ' and others' : ''}).` : '.'));
      } else if (rel.kind === 'shared') {
        const c = ctx.lineage.name(rel.ancestor);
        out.push(el('p', null, A, ' and ', B, ' both descend from ', link(topicLink(rel.ancestor), c.en),
          `: ${plural(rel.firstPath.length - 1, 'generation')} on one side, ${rel.secondPath.length - 1} on the other.`));
      }
    }
  }
  return out;
}

export function meetings(ctx: Ctx): { node: HTMLElement; refresh: () => void } | null {
  const { study, tanakh: t } = ctx;
  const wordUnits = study.units.filter(u => u.kind === 'word');
  if (wordUnits.length < 2) return null;
  const relations = el('div', { class: 'relations' });
  const refresh = () => {
    const lines = relationLine(ctx);
    replace(relations, lines.length ? [el('h3', null, 'By descent'), ...lines] : null);
  };

  const blocks: Child[] = [];
  for (const m of study.meetings) {
    const mark = [m.a, m.b];
    const title = el('h3', null, he('span', null, m.a), ' and ', he('span', null, m.b));
    const lines: Child[] = [];
    if (m.same.length) {
      lines.push(el('p', null, `${plural(m.same.length, 'verse holds', 'verses hold')} both words.`));
      m.same.slice(0, 3).forEach((id, i) => lines.push(sourceBlock(t.ref(id).ref, { open: i === 0, mark })));
      if (m.same.length > 3) lines.push(el('p', { class: 'ref-list' }, 'Also: ', m.same.slice(3).map(id => link(`https://www.sefaria.org/${t.ref(id).url}`, t.ref(id).ref))));
    }
    if (m.adjacent.length) {
      lines.push(el('p', null,
        m.same.length ? 'And in ' : 'No single verse holds both. In ',
        plural(m.adjacent.length, 'place'), ' they stand in neighbouring verses, one word in each.'));
      m.adjacent.slice(0, 3).forEach(([a, b], i) => lines.push(sourceBlock(t.spanRef(a, b).ref, { open: i === 0 && m.same.length === 0, mark, maxSegments: 2 })));
      if (m.adjacent.length > 3) lines.push(el('p', { class: 'ref-list' }, 'Also: ', m.adjacent.slice(3).map(([a, b]) => { const s = t.spanRef(a, b); return link(`https://www.sefaria.org/${s.url}`, s.ref); })));
    }
    blocks.push(el('div', { class: 'meeting' }, title, lines));
  }
  if (study.meetings.length === 0) {
    blocks.push(el('p', null, 'No verse in Tanakh holds two of these words together, and none stand in neighbouring verses.'));
  }

  const node = el('section', { id: 'together', class: 'together' },
    el('p', { class: 'kicker' }, 'The words together'),
    el('h2', null, 'Where the names meet'),
    el('p', null, 'A name of several words is also a set of meetings. These are the places in Tanakh where its words share a verse, or stand one verse apart.'),
    blocks,
    relations,
  );
  refresh();
  return { node, refresh };
}

// ───────────────────────── a verse for the name ─────────────────────────

export function nameVerse(ctx: Ctx): HTMLElement {
  const { study, tanakh: t } = ctx;
  const given = study.input.given.replace(/ /g, '');
  const first = baseLetter(given[0]), last = baseLetter(given[given.length - 1]);
  const ranked = rankNameVerses(t, study.nameVerses, study.input.given.split(' '));
  const nameWords = study.input.given.split(' ').filter(w => !CONNECTORS.has(w));
  const psalms = ranked.filter(v => v.bookEn === 'Psalms').length;
  const list = el('div', { class: 'verse-list' });
  let shown = 0;
  const more = el('button', { type: 'button', class: 'quiet-button' });
  const add = (n: number) => {
    ranked.slice(shown, shown + n).forEach(v => list.appendChild(sourceBlock(v.ref, { mark: nameWords, label: he('span', null, v.text) })));
    shown = Math.min(ranked.length, shown + n);
    if (shown >= ranked.length) more.remove();
    else more.textContent = `Show ${Math.min(10, ranked.length - shown)} more of ${ranked.length}`;
  };
  more.addEventListener('click', () => add(10));
  add(6);

  return el('section', { id: 'verse', class: 'verse' },
    el('p', { class: 'kicker' }, 'A custom'),
    el('h2', null, 'A verse for the name'),
    el('p', null,
      'Many people close their daily prayer with a verse that begins with the first letter of their name and ends with its last. The custom is printed in Rashi’s commentary on Micah, in a line some editions set in brackets:'),
    sourceBlock('Rashi on Micah 6:9:4', { open: true, maxSegments: 1 }),
    ranked.length
      ? [
        el('p', null,
          `${plural(ranked.length, 'verse')} in Tanakh `, ranked.length === 1 ? 'opens' : 'open', ' with ', he('strong', null, letterInfo(first)?.letter ?? first),
          ranked.length === 1 ? ' and closes with ' : ' and close with ', he('strong', null, letterInfo(last)?.letter ?? last),
          psalms ? `, ${psalms} of them in Psalms.` : '.',
          ' Verses that hold a word of the name come first, then Psalms, then the Torah. Open one to read it with its vowels and a translation.'),
        list, shown < ranked.length ? more : null,
        el('p', { class: 'fine' }, 'Which verse a person says is a matter of family and community custom. Ask your rav which is yours.'),
      ]
      : el('p', null, 'No verse in this edition of Tanakh opens and closes with those two letters.'),
  );
}

// ───────────────────────── the day of birth ─────────────────────────

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

// ───────────────────────── how this was checked ─────────────────────────

export function method(ctx: Ctx): HTMLElement {
  const { study, tanakh: t, lineage } = ctx;
  const m = t.meta;
  const chips: Child[] = [];
  for (const u of study.units) {
    chips.push(el('li', null, he('span', null, u.label), ' ', el('b', null, u.verses.length)));
    if (u.plural) chips.push(el('li', null, he('span', null, u.plural.label), ' ', el('b', null, u.plural.verses.length)));
  }
  if (study.patronymic) chips.push(el('li', null, he('span', null, study.patronymic.label), ' ', el('b', null, study.patronymic.verses.length)));

  return el('section', { id: 'method', class: 'method' },
    el('p', { class: 'kicker' }, 'Method'),
    el('h2', null, 'How the name was checked'),
    el('p', null,
      `All ${m.verses.toLocaleString('en')} verse records of the Hebrew Tanakh in the edition “${m.edition}” were searched after removing vowel and cantillation marks and splitting words at punctuation. `,
      'Totals count verses that contain the exact separate word. Forms with a prefix attached, and other spellings, are counted separately. ',
      'Two of the records (Joshua 21:36-37) are empty in this edition.'),
    el('ul', { class: 'chips' }, chips),
    el('p', null,
      'Counts show where a spelling occurs. A spelling can belong to more than one person or to an ordinary word, and a count never establishes anyone’s ancestry.'),
    el('h3', null, 'Where every part comes from'),
    el('dl', { class: 'provenance' },
      el('dt', null, 'Counts in Tanakh'),
      el('dd', null, `${m.edition} (Dovi and contributors, Hebrew Wikisource), ${m.license}, taken from the Sefaria Export and reduced to consonants on ${m.built}. The reduced text is shared under the same licence.`),
      el('dt', null, 'Verses, Zohar, Mishnah, Talmud, Midrash'),
      el('dd', null, 'Fetched from Sefaria while you read, one request at a time. Each passage shows its reference, edition and licence. Where an edition states no licence, the app links to Sefaria and copies nothing; that is why the Aramaic of the Zohar is linked and its public-domain 1933 English is shown.',
        COMMERCIAL ? ' This is a commercial build, so editions under a non-commercial licence are linked rather than shown.' : ' This is a free build; editions under a non-commercial licence are shown with credit and would be links only in a paid one.'),
      el('dt', null, 'The letters'),
      el('dd', null, 'Zohar, Introduction 6:22-39 on Sefaria. The short summaries beside each letter are adapted from the Soncino translation (London, 1933, public domain); the full passage is always shown with them.'),
      el('dt', null, 'People and lines of descent'),
      el('dd', null, `Sefaria’s topic pages and the parent and child links between them. A snapshot of ${Object.keys(lineage.nodes).length} people taken on ${lineage.built} ships with the app; anyone missing is looked up live.`),
      el('dt', null, 'Dates'),
      el('dd', null, 'Hebcal (@hebcal/core, GPL-2.0), running in your browser.'),
    ),
    el('h3', null, 'What leaves this device'),
    el('p', null,
      'The words of the name are sent to Sefaria, because that is how its search and lookup work. Nothing else is sent to anyone: no birth date, no account, no analytics. The address of this page holds the name so that it can be shared; it never holds the birth date.'),
    el('p', { class: 'fine' },
      'Hebrew is shown as each edition writes it, divine names included, with cantillation marks removed for reading. Nothing here is a ruling of halakhah; for practice, ask a rav.'),
  );
}
