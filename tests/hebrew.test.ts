import { describe, expect, it } from 'vitest';
import { gematria, gematriaKatan, hebrewNumeral, hebrewWords, normalizeName, stripCantillation, stripMarks, letterInfo } from '../src/lib/hebrew';

describe('gematria', () => {
  it.each([
    ['אברהם', 248],
    ['ציון', 156],
    ['חזקיהו', 136],
    ['משה', 345],
    ['אחד', 13],
  ])('%s = %i', (word, value) => {
    expect(gematria(word)).toBe(value);
  });

  it('ignores vowel points and spaces', () => {
    expect(gematria('אַבְרָהָם')).toBe(248);
    expect(gematria('בן ציון')).toBe(52 + 156);
  });

  it('gives final letters their base value', () => {
    expect(letterInfo('ם')?.value).toBe(40);
    expect(letterInfo('ן')?.en).toBe('Nun');
  });

  it('reduces to small numbers', () => {
    expect(gematriaKatan('אברהם')).toBe(1 + 2 + 2 + 5 + 4);
  });
});

describe('Hebrew numerals', () => {
  it.each([
    [1, 'א׳'], [15, 'ט״ו'], [16, 'ט״ז'], [18, 'י״ח'], [156, 'קנ״ו'], [248, 'רמ״ח'], [400, 'ת׳'], [5787, 'ה׳תשפ״ז'],
  ])('%i -> %s', (n, s) => {
    expect(hebrewNumeral(n)).toBe(s);
  });
});

describe('normalising', () => {
  it('strips marks', () => {
    expect(stripMarks('בְּרֵאשִׁ֖ית')).toBe('בראשית');
  });
  it('keeps vowels when only cantillation is removed', () => {
    expect(stripCantillation('בְּרֵאשִׁ֖ית בָּרָ֣א')).toBe('בְּרֵאשִׁית בָּרָא');
  });
  it('splits at punctuation, maqaf included', () => {
    expect(hebrewWords('הַר־צִיּוֹן, (כתיב) [קרי]')).toEqual(['הר', 'ציון', 'כתיב', 'קרי']);
  });
  it('reads ready-made letter forms as plain letters', () => {
    expect(hebrewWords('\uFB2Aלום')).toEqual(['שלום']);            // shin with its dot as one character
    expect(hebrewWords('\uFB4F')).toEqual(['אל']);                 // the alef-lamed ligature
  });
  it('does not break a word at an apostrophe or a geresh', () => {
    expect(hebrewWords("ז'אן")).toEqual(['זאן']);
    expect(hebrewWords('ג׳ורג׳')).toEqual(['גורג']);
    expect(hebrewWords('רמב״ם')).toEqual(['רמבם']);
    expect(hebrewWords("'בן' 'ציון'")).toEqual(['בן', 'ציון']);    // marks around words still separate nothing
  });
  it('normalises a typed name', () => {
    expect(normalizeName('  בֶּן   צִיּוֹן ')).toBe('בן ציון');
  });
});
