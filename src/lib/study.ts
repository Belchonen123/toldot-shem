// Turns what a person typed into a plan of study: which words to look up,
// what the Tanakh index says about each, and how the words meet.
import { CONNECTORS, gematria, gematriaKatan, hebrewWords, isHebrewLetter } from './hebrew';
import type { FormCount, Tanakh, VerseRef } from './tanakh';

export type Link = 'ben' | 'bat' | '';

export interface StudyInput {
  given: string;     // the person's own Hebrew name
  parent: string;    // a parent's Hebrew name, or ''
  link: Link;        // the word that joins the two in the name; '' when no parent is named
  kin: Link;         // son or daughter as the reader chose it, kept with or without a parent; '' = not said
  english: string;   // the name in English letters, if the person gave it
}

export interface Unit {
  key: string;                 // stable id for the page
  kind: 'word' | 'phrase';
  role: 'given' | 'parent';
  words: string[];             // one word, or the words of a phrase
  label: string;               // as written
  gematria: number;
  verses: number[];            // verses with the exact word or phrase
  prefixed: FormCount[];       // word units only: forms with a prefix attached
  plural?: { label: string; verses: number[] }; // בני / בנות form of a בן / בת name
  first: VerseRef | null;      // where it first stands in Tanakh
  byBook: number[];
}

export interface Meeting {
  a: string;
  b: string;
  same: number[];
  adjacent: [number, number][];
}

/** Everything about a name that needs no Tanakh: enough to draw the cover at once. */
export interface NameLayout {
  input: StudyInput;
  full: string;                // the whole name as written, e.g. משה בן עמרם
  letters: { ch: string; role: 'given' | 'link' | 'parent' | 'space' }[];
  gematria: { given: number; parent: number; total: number; katan: number };
}

export interface Study extends NameLayout {
  units: Unit[];
  meetings: Meeting[];
  patronymic: { label: string; verses: number[] } | null;
  nameVerses: number[];        // verses that open and close like the given name
}

const LINK_WORD: Record<Link, string> = { ben: 'בן', bat: 'בת', '': '' };

export function cleanInput(raw: Partial<StudyInput>): StudyInput {
  const given = hebrewWords(raw.given ?? '').join(' ');
  const parent = hebrewWords(raw.parent ?? '').join(' ');
  // "Daughter of" is a choice the reader made. "Son of" is where the form starts,
  // so without a parent's name beside it, it says nothing.
  const daughter = raw.link === 'bat' || raw.kin === 'bat';
  const link: Link = parent ? (daughter ? 'bat' : 'ben') : '';
  const kin: Link = daughter ? 'bat' : parent ? 'ben' : '';
  return { given, parent, link, kin, english: (raw.english ?? '').trim().slice(0, 80) };
}

/** Which age of mitzvot to give: 12 for a daughter, 13 for a son, both when the reader did not say. */
export function mitzvahKinds(kin: Link): ('bar' | 'bat')[] {
  return kin === 'bat' ? ['bat'] : kin === 'ben' ? ['bar'] : ['bat', 'bar'];
}

export function fullName(input: StudyInput): string {
  return [input.given, LINK_WORD[input.link], input.parent].filter(Boolean).join(' ');
}

function wordUnit(t: Tanakh, word: string, role: 'given' | 'parent'): Unit {
  const verses = t.word(word);
  const prefixed = t.prefixed(word);
  const firstId = verses[0] ?? Math.min(...prefixed.map(f => f.verses[0]).filter(v => v !== undefined), Infinity);
  return {
    key: `w-${word}`, kind: 'word', role, words: [word], label: word,
    gematria: gematria(word), verses, prefixed,
    first: Number.isFinite(firstId) ? t.ref(firstId) : null,
    byBook: t.byBook(verses),
  };
}

function phraseUnit(t: Tanakh, words: string[], role: 'given' | 'parent'): Unit {
  const verses = t.phrase(words);
  const unit: Unit = {
    key: `p-${words.join('-')}`, kind: 'phrase', role, words, label: words.join(' '),
    gematria: gematria(words.join('')), verses, prefixed: [],
    first: verses.length ? t.ref(verses[0]) : null,
    byBook: t.byBook(verses),
  };
  // "Son of X" names have a plural the Tanakh uses of a whole people: בני ציון.
  const plural = words[0] === 'בן' ? 'בני' : words[0] === 'בת' ? 'בנות' : null;
  if (plural) {
    const pw = [plural, ...words.slice(1)];
    unit.plural = { label: pw.join(' '), verses: t.phrase(pw) };
  }
  return unit;
}

export function layoutName(raw: Partial<StudyInput>): NameLayout {
  const input = cleanInput(raw);
  const letters: NameLayout['letters'] = [];
  const push = (s: string, role: 'given' | 'link' | 'parent') => {
    if (!s) return;
    if (letters.length) letters.push({ ch: ' ', role: 'space' });
    for (const ch of s) letters.push(isHebrewLetter(ch) ? { ch, role } : { ch: ' ', role: 'space' });
  };
  push(input.given, 'given');
  push(LINK_WORD[input.link], 'link');
  push(input.parent, 'parent');
  return {
    input,
    full: fullName(input),
    letters,
    gematria: {
      given: gematria(input.given),
      parent: gematria(input.parent),
      total: gematria(input.given) + gematria(input.parent),
      katan: gematriaKatan(input.given),
    },
  };
}

export function buildStudy(t: Tanakh, raw: Partial<StudyInput>): Study {
  const layout = layoutName(raw);
  const { input, full } = layout;
  const givenWords = input.given ? input.given.split(' ') : [];
  const parentWords = input.parent ? input.parent.split(' ') : [];

  const units: Unit[] = [];
  const seen = new Set<string>();
  const addWords = (words: string[], role: 'given' | 'parent', everything = false) => {
    for (const w of words) {
      if (seen.has(w) || (!everything && (CONNECTORS.has(w) || w.length < 2))) continue;
      seen.add(w);
      units.push(wordUnit(t, w, role));
    }
  };
  if (givenWords.length > 1) units.push(phraseUnit(t, givenWords, 'given'));
  addWords(givenWords, 'given');
  addWords(parentWords, 'parent');
  // A name that is only a joining word or a single letter still deserves a study.
  if (!units.some(u => u.kind === 'word')) addWords(givenWords, 'given', true);

  const wordUnits = units.filter(u => u.kind === 'word');
  const meetings: Meeting[] = [];
  for (let i = 0; i < wordUnits.length; i++) {
    for (let j = i + 1; j < wordUnits.length; j++) {
      const { same, adjacent } = t.together(wordUnits[i].verses, wordUnits[j].verses);
      if (same.length || adjacent.length) meetings.push({ a: wordUnits[i].label, b: wordUnits[j].label, same, adjacent });
    }
  }

  return {
    ...layout, units, meetings,
    patronymic: input.parent ? { label: full, verses: t.phrase(full.split(' ')) } : null,
    nameVerses: input.given ? t.nameVerses(input.given) : [],
  };
}

/** Order candidate verses for a name: Psalms first (the usual custom), then Torah, then the rest. */
export function rankNameVerses(t: Tanakh, ids: number[], nameWords: string[]): VerseRef[] {
  const wanted = nameWords.filter(w => !CONNECTORS.has(w));
  const score = (v: VerseRef) => {
    const words = v.text.split(' ');
    const holdsName = wanted.some(w => words.includes(w)) ? 0 : 1;
    const shelf = v.bookEn === 'Psalms' ? 0 : v.section === 'Torah' ? 1 : 2;
    return holdsName * 10 + shelf;
  };
  return ids.map(id => t.ref(id)).sort((a, b) => score(a) - score(b) || a.id - b.id);
}
