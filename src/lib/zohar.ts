// The Zohar's account of the letters (Zohar, Introduction 6:22-39, in the
// printed editions 2b-3b): before the world was made, each letter came before
// the Holy One and asked to be the one creation begins with.
//
// The paragraph numbers below were read off Sefaria and are re-checked against
// the live text by `npm run verify:live`. The one-line summaries are adapted
// from the Soncino translation (London, 1933, public domain) as Sefaria serves
// it; the app always shows the full passage beside them.
import { baseLetter } from './hebrew';

export interface ZoharLetter {
  letter: string;
  refs: string[];       // Sefaria references, in reading order
  soncinoName: string;  // how the 1933 translation spells the letter
  plea: string;         // what the letter says for itself (adapted)
  answer: string;       // what it is told (adapted)
  shared?: string;      // set when the letter has no paragraph of its own
}

const R = (n: number) => `Zohar, Introduction 6:${n}`;

export const ZOHAR_LETTERS_OPENING = R(22);
export const ZOHAR_LETTERS_CLOSING = R(39);
export const ZOHAR_ENGLISH_EDITION = 'The Zohar; London, Soncino Press, 1933';

export const ZOHAR_LETTERS: ZoharLetter[] = [
  { letter: 'א', refs: [R(38)], soncinoName: 'Aleph',
    plea: 'Alef does not come forward at all: she saw every other letter turned away, and Bet had already been given the gift.',
    answer: 'She stays the first of the letters, and unity is expressed through her alone.' },
  { letter: 'ב', refs: [R(37)], soncinoName: 'Beth',
    plea: 'Bet stands for the blessings (berakhot) offered above and below.',
    answer: 'With her the world is created; she opens the Torah.' },
  { letter: 'ג', refs: [R(36)], soncinoName: 'Gimel',
    plea: 'Gimel comes forward together with Dalet. Gimel signifies beneficence (gemul).',
    answer: 'The two are told to stay side by side, so that one maintains the other.' },
  { letter: 'ד', refs: [R(36)], soncinoName: 'Daleth',
    plea: 'Dalet comes forward together with Gimel. Dalet signifies poverty (dalut).',
    answer: 'The two are told to stay side by side, because the poor will always need benevolence.' },
  { letter: 'ה', refs: [R(35)], soncinoName: 'He’', shared: 'ו',
    plea: 'He is answered together with Vav, as a letter of the divine Name.',
    answer: 'It is enough for both to be engraved in the Name.' },
  { letter: 'ו', refs: [R(35)], soncinoName: 'Vau',
    plea: 'Vav is one of the letters of the divine Name.',
    answer: 'It is enough for Vav, and for He, to be engraved in the Name.' },
  { letter: 'ז', refs: [R(34)], soncinoName: 'Zayin',
    plea: 'Zayin stands for keeping Shabbat: “Remember (zakhor) the Sabbath day.”',
    answer: 'She is shaped like a sword or a lance and so represents war.' },
  { letter: 'ח', refs: [R(33)], soncinoName: 'Heth', shared: 'ט',
    plea: 'Chet has no plea of her own; she is named beside Tet.',
    answer: 'Joined with Tet she spells sin (chet).' },
  { letter: 'ט', refs: [R(33)], soncinoName: 'Teth',
    plea: 'Through Tet the Holy One is called good (tov).',
    answer: 'Her goodness is hidden away for the world to come, and Chet stands at her side.' },
  { letter: 'י', refs: [R(32)], soncinoName: 'Yod',
    plea: 'Yod stands first in the sacred Name.',
    answer: 'It is enough for her to be engraved in the Name; she must not be removed from it.' },
  { letter: 'כ', refs: [R(31), R(30)], soncinoName: 'Kaph',
    plea: 'Kaf is the Holy One’s honour (kavod); when she left the throne of glory, the worlds shook.',
    answer: 'She is sent back to her place because she also begins extermination (kelayah). With Mem and Lamed she spells king (melekh).' },
  { letter: 'ל', refs: [R(30)], soncinoName: 'Lamed', shared: 'מ',
    plea: 'Lamed has no plea of her own; she is named beside Mem and Kaf.',
    answer: 'The three stay in place, since the world cannot exist without a king (melekh).' },
  { letter: 'מ', refs: [R(30)], soncinoName: 'Mim',
    plea: 'Mem begins the word king (melekh), the Holy One’s title.',
    answer: 'The world needs a king, so she returns to her place with Lamed and Kaf.' },
  { letter: 'נ', refs: [R(29)], soncinoName: 'Nun',
    plea: 'Nun begins “fearful (nora) in praises” and “comely (nava) is praise for the righteous.”',
    answer: 'She also stands for the falling (noflim), so she stays under the support of Samekh.' },
  { letter: 'ס', refs: [R(28)], soncinoName: 'Samekh',
    plea: 'Samekh is the upholding (semikhah) of the fallen.',
    answer: 'That is the reason she must stay in her place: the fallen depend on her.' },
  { letter: 'ע', refs: [R(27)], soncinoName: '‘Ayin', shared: 'פ',
    plea: 'Ayin pleads that she represents humility (anavah).',
    answer: 'She is refused as standing for iniquity (avon).' },
  { letter: 'פ', refs: [R(27)], soncinoName: 'Pe',
    plea: 'Pe signifies redemption and deliverance (purkana, pedut).',
    answer: 'She also represents transgression (pesha).' },
  { letter: 'צ', refs: [R(26)], soncinoName: 'Zade',
    plea: 'Tsadi is the sign of the righteous (tsadikim) and of the Holy One, who is called righteous.',
    answer: 'She must stay concealed, so as not to give the world cause for offence.' },
  { letter: 'ק', refs: [R(24), R(25)], soncinoName: 'Koph', shared: 'ש',
    plea: 'Kof has no plea of her own; she appears in the answer given to Shin.',
    answer: 'With Resh she draws Shin in to spell falsehood (sheker).' },
  { letter: 'ר', refs: [R(24), R(25)], soncinoName: 'Resh', shared: 'ש',
    plea: 'Resh has no plea of her own; she appears in the answer given to Shin.',
    answer: 'With Kof she draws Shin in to spell falsehood (sheker).' },
  { letter: 'ש', refs: [R(24), R(25)], soncinoName: 'Shin',
    plea: 'Shin begins the divine name Shaddai.',
    answer: 'She is true, but Kof and Resh draw her into the word falsehood (sheker).' },
  { letter: 'ת', refs: [R(23)], soncinoName: 'Tau',
    plea: 'Tav is the closing letter of truth (emet), which is engraved on the Holy One’s seal.',
    answer: 'She will mark the foreheads of the faithful, and she also closes the word death (mavet).' },
];

const BY_LETTER = new Map(ZOHAR_LETTERS.map(z => [z.letter, z]));

export const zoharLetter = (ch: string): ZoharLetter | undefined => BY_LETTER.get(baseLetter(ch));

// ───────────────── the Zohar on a weekly portion ─────────────────

export interface ZoharSection { en: string; he: string; chapters: number }

/**
 * Find the Zohar's section for a weekly portion. Hebcal and Sefaria spell the
 * portions alike in English apart from hyphens and apostrophes, so names are
 * compared letters-only. Some portions have no section in the Zohar.
 */
export function zoharForParsha(sections: ZoharSection[], parshaEn: string): ZoharSection | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  const want = norm(parshaEn);
  return sections.find(s => norm(s.en) === want);
}
