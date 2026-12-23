// Hebrew text helpers: normalising, numbering and naming letters.

export const FINALS: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

export interface LetterInfo {
  letter: string;
  he: string;      // the letter's Hebrew name
  en: string;      // the letter's English name
  value: number;   // standard numeric value
}

export const LETTERS: LetterInfo[] = [
  { letter: 'א', he: 'אל״ף', en: 'Alef', value: 1 },
  { letter: 'ב', he: 'בי״ת', en: 'Bet', value: 2 },
  { letter: 'ג', he: 'גימ״ל', en: 'Gimel', value: 3 },
  { letter: 'ד', he: 'דל״ת', en: 'Dalet', value: 4 },
  { letter: 'ה', he: 'ה״א', en: 'He', value: 5 },
  { letter: 'ו', he: 'וא״ו', en: 'Vav', value: 6 },
  { letter: 'ז', he: 'זי״ן', en: 'Zayin', value: 7 },
  { letter: 'ח', he: 'חי״ת', en: 'Chet', value: 8 },
  { letter: 'ט', he: 'טי״ת', en: 'Tet', value: 9 },
  { letter: 'י', he: 'יו״ד', en: 'Yod', value: 10 },
  { letter: 'כ', he: 'כ״ף', en: 'Kaf', value: 20 },
  { letter: 'ל', he: 'למ״ד', en: 'Lamed', value: 30 },
  { letter: 'מ', he: 'מ״ם', en: 'Mem', value: 40 },
  { letter: 'נ', he: 'נו״ן', en: 'Nun', value: 50 },
  { letter: 'ס', he: 'סמ״ך', en: 'Samekh', value: 60 },
  { letter: 'ע', he: 'עי״ן', en: 'Ayin', value: 70 },
  { letter: 'פ', he: 'פ״א', en: 'Pe', value: 80 },
  { letter: 'צ', he: 'צד״י', en: 'Tsadi', value: 90 },
  { letter: 'ק', he: 'קו״ף', en: 'Kof', value: 100 },
  { letter: 'ר', he: 'רי״ש', en: 'Resh', value: 200 },
  { letter: 'ש', he: 'שי״ן', en: 'Shin', value: 300 },
  { letter: 'ת', he: 'תי״ו', en: 'Tav', value: 400 },
];

const BY_LETTER = new Map(LETTERS.map(l => [l.letter, l]));

/** Base (non-final) form of a letter. */
export const baseLetter = (ch: string): string => FINALS[ch] ?? ch;

export const letterInfo = (ch: string): LetterInfo | undefined => BY_LETTER.get(baseLetter(ch));

export const isHebrewLetter = (ch: string): boolean => ch >= '\u05D0' && ch <= '\u05EA';

/** Remove vowel points and cantillation marks. */
export function stripMarks(s: string): string {
  return s.replace(/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g, '');
}

/** Remove cantillation only; vowel points stay. Used when showing verses. */
export function stripCantillation(s: string): string {
  return s.replace(/[\u0591-\u05AF\u05BD\u05C0]/g, '').replace(/\s+/g, ' ').trim();
}

/** Hebrew words of a string, without marks or punctuation. */
export function hebrewWords(s: string): string[] {
  const clean = stripMarks(s.normalize('NFKC'))              // ready-made letter-with-dot forms become plain letters
    .replace(/(?<=[\u05D0-\u05EA])['’`"׳״](?=[\u05D0-\u05EA])/g, '') // an apostrophe or geresh inside a word is not a break
    .replace(/[^\u05D0-\u05EA]+/g, ' ').trim();
  return clean ? clean.split(' ') : [];
}

/** A typed name reduced to letters and single spaces. */
export const normalizeName = (s: string): string => hebrewWords(s).join(' ');

/** Standard gematria (mispar hechrechi). Final letters keep their base value. */
export function gematria(s: string): number {
  let sum = 0;
  for (const ch of stripMarks(s)) sum += letterInfo(ch)?.value ?? 0;
  return sum;
}

/** Small-number gematria (mispar katan): each letter reduced to a single digit. */
export function gematriaKatan(s: string): number {
  let sum = 0;
  for (const ch of stripMarks(s)) {
    let v = letterInfo(ch)?.value ?? 0;
    while (v >= 10) v = v / 10;
    sum += v;
  }
  return sum;
}

/** Write a number in Hebrew letters, e.g. 248 -> רמ״ח. */
export function hebrewNumeral(n: number): string {
  if (n <= 0 || !Number.isFinite(n)) return '';
  let out = '';
  let rest = Math.floor(n);
  if (rest >= 1000) { out += hebrewNumeral(Math.floor(rest / 1000)).replace(/[״׳]/g, '') + '׳'; rest %= 1000; }
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  let s = hundreds[Math.floor(rest / 100)];
  rest %= 100;
  if (rest === 15) s += 'טו';
  else if (rest === 16) s += 'טז';
  else s += tens[Math.floor(rest / 10)] + ones[rest % 10];
  if (s.length === 1) s += '׳';
  else if (s.length > 1) s = s.slice(0, -1) + '״' + s.slice(-1);
  return out + s;
}

/** Words that join a name to a parent's name rather than naming anyone. */
export const CONNECTORS = new Set(['בן', 'בת', 'בר', 'ברת', 'אבן']);

/** Letters that attach to the front of a Hebrew word as prefixes. */
export const PREFIX_LETTERS = 'ובהכלמש';
