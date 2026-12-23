// The first page: write a name.
import type { BirthInput } from '../lib/calendar';
import { MAX_YEAR, MIN_YEAR } from '../lib/years';
import { baseLetter, hebrewWords, letterInfo } from '../lib/hebrew';
import { suggestHebrew } from '../lib/sefaria';
import type { Link, StudyInput } from '../lib/study';
import { el, he, replace } from './dom';
import { halo, reveal } from './letters';

/** What the form hands over: the name as typed, and the birth date if one was given. */
export interface EntryValues extends Omit<StudyInput, 'kin'> { birth: BirthInput | null }

export interface EntryDeps {
  initial: Partial<StudyInput> & { birth?: BirthInput | null };
  onSubmit: (v: EntryValues) => void;
}

const BOARD = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'כ', 'ך', 'ל', 'מ', 'ם', 'נ', 'ן', 'ס', 'ע', 'פ', 'ף', 'צ', 'ץ', 'ק', 'ר', 'ש', 'ת'];
const EXAMPLES: { given: string; parent: string; link: Link; english: string }[] = [
  { given: 'משה', parent: 'עמרם', link: 'ben', english: 'Moshe ben Amram' },
  { given: 'רחל', parent: 'לבן', link: 'bat', english: 'Rachel bat Lavan' },
  { given: 'דוד', parent: 'ישי', link: 'ben', english: 'David ben Yishai' },
];
const DEFAULT_TITLE = 'תולדות שם';

export function entryPage(deps: EntryDeps): HTMLElement {
  const init = deps.initial;
  const previewGiven = el('span', { class: 'name-line name-given' }, DEFAULT_TITLE);
  const previewParent = el('span', { class: 'name-line name-parent' });
  const preview = he('p', { class: 'name preview', 'aria-hidden': 'true' }, previewGiven, previewParent);

  const given = he('input', { id: 'given', name: 'given', type: 'text', autocomplete: 'off', spellcheck: 'false', required: true, value: init.given ?? '', 'aria-describedby': 'given-help given-error' });
  const parent = he('input', { id: 'parent', name: 'parent', type: 'text', autocomplete: 'off', spellcheck: 'false', value: init.parent ?? '' });
  const linkSel = el('select', { id: 'link', name: 'link', 'aria-label': 'Son of or daughter of' },
    el('option', { value: 'ben', selected: init.kin !== 'bat' }, 'בן  son of'),
    el('option', { value: 'bat', selected: init.kin === 'bat' }, 'בת  daughter of'));
  const english = el('input', { id: 'english', name: 'english', type: 'text', autocomplete: 'off', maxlength: '80', value: init.english ?? '' });

  const b = init.birth;
  const iso = b ? `${b.year}-${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')}` : '';
  const date = el('input', { id: 'birth', name: 'birth', type: 'date', 'aria-label': 'Date of birth', 'aria-describedby': 'birth-error', min: '1800-01-01', max: '2200-12-31', value: iso });
  const sunset = el('input', { id: 'sunset', name: 'sunset', type: 'checkbox', checked: b?.afterSunset });
  const cycle = el('select', { id: 'cycle', name: 'cycle' },
    el('option', { value: 'diaspora', selected: !b?.israel }, 'Outside Israel'),
    el('option', { value: 'israel', selected: b?.israel }, 'In Israel'));

  const error = el('p', { class: 'field-error', id: 'given-error', role: 'alert' });
  const dateError = el('p', { class: 'field-error', id: 'birth-error', role: 'alert' });
  const suggestions = el('div', { class: 'suggestions', 'aria-live': 'polite' });

  let active: HTMLInputElement = given;
  const refresh = () => {
    const g = hebrewWords(given.value).join(' ');
    const p = hebrewWords(parent.value).join(' ');
    previewGiven.textContent = g || DEFAULT_TITLE;
    previewParent.textContent = g && p ? `${linkSel.value === 'bat' ? 'בת' : 'בן'} ${p}` : '';
    preview.classList.toggle('typed', Boolean(g));
    error.textContent = '';
  };

  // A name typed in English letters: ask Sefaria for Hebrew spellings.
  let timer = 0;
  let asked = '';
  const suggest = () => {
    const raw = given.value.trim();
    window.clearTimeout(timer);
    if (!/^[A-Za-z][A-Za-z '\-]{1,30}$/.test(raw)) { asked = ''; replace(suggestions); return; }
    timer = window.setTimeout(async () => {
      asked = raw;
      replace(suggestions, el('p', { class: 'loading' }, 'Looking for Hebrew spellings on Sefaria'));
      try {
        const list = await suggestHebrew(raw);
        if (asked !== raw || given.value.trim() !== raw) return; // the field has moved on
        replace(suggestions, list.length
          ? [el('span', { class: 'suggest-label' }, 'Did you mean'),
            ...list.map(s => el('button', { type: 'button', class: 'chip', onclick: () => {
              given.value = s.he;
              if (!english.value) english.value = raw;
              replace(suggestions); refresh(); given.focus();
            } }, he('span', null, s.he), ` ${s.en}`))]
          : el('p', { class: 'fine' }, 'Sefaria has no biblical figure under that spelling. Open the letter board to write the name in Hebrew.'));
      } catch {
        if (asked === raw && given.value.trim() === raw) replace(suggestions, el('p', { class: 'fine' }, 'Sefaria did not answer. Open the letter board to write the name in Hebrew.'));
      }
    }, 550);
  };

  given.addEventListener('input', () => { refresh(); suggest(); });
  parent.addEventListener('input', refresh);
  linkSel.addEventListener('change', refresh);
  // The letter board writes at the place the caret was when the field was last used.
  // Focus stays on the board, so a keyboard user can press one key after another.
  const caret = new Map<HTMLInputElement, [number, number]>();
  const remember = (f: HTMLInputElement) => () => { caret.set(f, [f.selectionStart ?? f.value.length, f.selectionEnd ?? f.value.length]); };
  for (const f of [given, parent]) {
    f.addEventListener('focus', () => { active = f; });
    for (const ev of ['blur', 'keyup', 'click', 'input']) f.addEventListener(ev, remember(f));
  }
  const place = (): [number, number] => {
    const [a, b] = caret.get(active) ?? [active.value.length, active.value.length];
    return [Math.min(a, active.value.length), Math.min(b, active.value.length)];
  };
  const write = (from: number, to: number, text: string) => {
    active.value = active.value.slice(0, from) + text + active.value.slice(to);
    const at = from + text.length;
    caret.set(active, [at, at]);
    if (document.activeElement === active) active.setSelectionRange(at, at);
    window.clearTimeout(timer);
    asked = '';
    replace(suggestions);
    refresh();
  };
  const insert = (text: string) => { const [a, b] = place(); write(a, b, text); };
  const erase = () => {
    const [a, b] = place();
    if (a === b && a === 0) return;
    write(a === b ? a - 1 : a, b, '');
  };

  // Each key is named in English with the letter after it: "Letter Nun נ", "Letter final Nun ן".
  const keyName = (ch: string): string => `Letter ${baseLetter(ch) === ch ? '' : 'final '}${letterInfo(ch)?.en ?? ''} ${ch}`.replace(/ +/g, ' ');
  const board = el('div', { class: 'board', id: 'board', hidden: true },
    he('div', { class: 'board-keys' }, BOARD.map(ch => el('button', { type: 'button', class: 'key', lang: 'en', 'aria-label': keyName(ch), onclick: () => insert(ch) }, he('span', null, ch)))),
    el('div', { class: 'board-row' },
      el('button', { type: 'button', class: 'key wide', onclick: () => insert(' ') }, 'Space'),
      el('button', { type: 'button', class: 'key wide', onclick: erase }, 'Delete')),
    el('p', { class: 'fine' }, 'Letters go into the field you used last: the name, or the parent’s name.'));
  const boardToggle = el('button', {
    type: 'button', class: 'text-button', 'aria-expanded': 'false', 'aria-controls': 'board',
    onclick: () => {
      board.hidden = !board.hidden;
      boardToggle.setAttribute('aria-expanded', String(!board.hidden));
      boardToggle.textContent = board.hidden ? 'Open the letter board' : 'Close the letter board';
    },
  }, 'Open the letter board');

  const submit = (e: Event) => {
    e.preventDefault();
    const g = hebrewWords(given.value).join(' ');
    if (!g) {
      error.textContent = /[A-Za-z]/.test(given.value)
        ? 'Write the name in Hebrew letters. Pick a suggested spelling, or open the letter board.'
        : 'Write a Hebrew name to study.';
      given.focus();
      return;
    }
    let birth: BirthInput | null = null;
    dateError.textContent = '';
    if (date.value) {
      const [y, m, d] = date.value.split('-').map(Number);
      if (!(y >= MIN_YEAR && y <= MAX_YEAR)) {
        dateError.textContent = `Enter a year between ${MIN_YEAR} and ${MAX_YEAR}, or clear the date.`;
        date.focus();
        return;
      }
      birth = { year: y, month: m, day: d, afterSunset: sunset.checked, israel: cycle.value === 'israel' };
    } else if (date.validity.badInput) {
      dateError.textContent = 'That date is not complete. Finish it, or clear it.';
      date.focus();
      return;
    }
    deps.onSubmit({
      given: g,
      parent: hebrewWords(parent.value).join(' '),
      link: linkSel.value === 'bat' ? 'bat' : 'ben',
      english: english.value.trim(),
      birth,
    });
  };

  const useExample = (x: (typeof EXAMPLES)[number]) => {
    window.clearTimeout(timer);
    asked = '';
    replace(suggestions);
    given.value = x.given; parent.value = x.parent; linkSel.value = x.link; english.value = x.english;
    refresh();
    given.focus();
  };

  const form = el('form', { class: 'entry-form', novalidate: true, onsubmit: submit },
    el('div', { class: 'field' },
      el('label', { for: 'given' }, 'Hebrew name'),
      given,
      el('p', { class: 'help', id: 'given-help' }, 'In Hebrew letters. No Hebrew keyboard? Type the name in English for suggestions, or ', boardToggle, '.'),
      suggestions,
      error),
    board,
    el('div', { class: 'field' },
      el('label', { for: 'parent' }, 'A parent’s Hebrew name ', el('span', { class: 'optional' }, 'optional')),
      el('div', { class: 'joined' }, linkSel, parent)),
    el('div', { class: 'field' },
      el('label', { for: 'english' }, 'The name in English letters ', el('span', { class: 'optional' }, 'optional')),
      english,
      el('p', { class: 'help' }, 'Shown on the cover, the way you spell it.')),
    el('fieldset', { class: 'field birth-fields' },
      el('legend', null, 'Date of birth ', el('span', { class: 'optional' }, 'optional')),
      el('div', { class: 'birth-row' },
        date,
        el('label', { class: 'check', for: 'sunset' }, sunset, 'Born after sunset'),
        el('label', { class: 'inline', for: 'cycle' }, 'Torah readings as read', cycle)),
      el('p', { class: 'help' }, 'Adds the Hebrew date, the Torah portion of that week and the Zohar on it. The date stays on this device.'),
      dateError),
    el('button', { type: 'submit', class: 'primary' }, 'Study this name'),
    el('p', { class: 'examples' }, 'Or begin with ',
      EXAMPLES.flatMap((x, i) => [i ? ', ' : '', el('button', { type: 'button', class: 'text-button', onclick: () => useExample(x) }, he('span', null, `${x.given} ${x.link === 'bat' ? 'בת' : 'בן'} ${x.parent}`))]), '.'),
  );

  const stage = el('div', { class: 'cover-stage' }, halo(), preview);
  reveal(stage);
  const page = el('div', { class: 'entry' },
    el('header', { class: 'entry-mast' }, el('span', null, 'Toldot Shem'), el('span', { class: 'mast-sub' }, 'the generations of a name')),
    el('main', null,
      stage,
      el('h1', { class: 'entry-title' }, 'Study a Hebrew name'),
      el('p', { class: 'entry-lede' },
        'Write a name and read it the old way: letter by letter in the Zohar, word by word through Tanakh, and by the day it was given. Every passage comes from Sefaria with its reference.'),
      form,
      el('p', { class: 'entry-privacy' },
        'The name is sent to Sefaria to find its sources. Nothing else leaves this device.'),
    ),
  );
  refresh();
  return page;
}
