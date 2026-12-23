// One passage from Sefaria: fetched live, shown with its reference, its
// edition and its licence, or linked when the licence allows no more.
import { PREFIX_LETTERS, stripCantillation, stripMarks } from '../lib/hebrew';
import { classifyLicense, licenseLabel } from '../lib/license';
import { getText, refLink, type Edition, type SourceText } from '../lib/sefaria';
import { cleanText, el, he, link, replace, type Child } from './dom';

export interface SourceOptions {
  open?: boolean;            // load and show at once
  preferEnglish?: string;    // a named English edition to ask for first
  mark?: string[];           // Hebrew words to highlight
  maxSegments?: number;      // how much of a long passage to show
  label?: Child;             // extra line in the heading, e.g. the verse without vowels
  hideHebrew?: boolean;
}

const lettersOnly = (s: string) => stripMarks(s).replace(/[^\u05D0-\u05EA]/g, '');

function isNameWord(token: string, targets: string[]): boolean {
  const t = lettersOnly(token);
  if (!t) return false;
  return targets.some(w => {
    if (t === w) return true;
    if (!t.endsWith(w)) return false;
    const prefix = t.slice(0, t.length - w.length);
    return prefix.length <= 3 && [...prefix].every(c => PREFIX_LETTERS.includes(c));
  });
}

/** Hebrew text as nodes, with the studied words wrapped in <mark>. */
export function markHebrew(text: string, targets: string[]): Child[] {
  if (!targets.length) return [text];
  return text.split(/([\s־]+)/).map(part => (isNameWord(part, targets) ? el('mark', null, part) : part));
}

function creditLine(label: string, e: Edition): Child {
  const cls = classifyLicense(e.license);
  const title = e.versionTitle || 'edition not named';
  return el('span', { class: 'credit-item' }, `${label}: ${title}, ${cls === 'link-only' ? 'licence not stated' : licenseLabel(e.license)}`);
}

function renderLoaded(body: HTMLElement, src: SourceText, opts: SourceOptions): void {
  const max = opts.maxSegments ?? 3;
  const parts: Child[] = [];
  const original = /^(Zohar|Tikkunei Zohar)/.test(src.ref) ? 'Aramaic' : 'Hebrew';
  let linkedOriginal: Child = null;

  if (!opts.hideHebrew) {
    if (src.he?.shown) {
      const segs = src.he.text.slice(0, max).map(s => stripCantillation(cleanText(s)));
      parts.push(he('div', { class: 'source-he' }, segs.map(s => el('p', null, markHebrew(s, opts.mark ?? [])))));
    } else if (src.he) {
      linkedOriginal = el('p', { class: 'source-note' },
        `The ${original} is not copied here, because its edition on Sefaria (${src.he.versionTitle}) states no licence. `,
        link(src.link, `Read the ${original} on Sefaria`, { 'aria-label': `Read the ${original} on Sefaria: ${src.ref}` }), '.');
    }
  }
  if (src.en?.shown) {
    const segs = src.en.text.slice(0, max).map(cleanText);
    parts.push(el('div', { class: 'source-en' }, segs.map(s => el('p', null, s))));
  } else if (src.en) {
    parts.push(el('p', { class: 'source-note' },
      `English: read it on Sefaria. This translation (${src.en.versionTitle}) does not state a licence that allows copying.`));
  } else {
    parts.push(el('p', { class: 'source-note' }, 'Sefaria has no English translation of this passage.'));
  }

  parts.push(linkedOriginal);

  const longest = Math.max(src.he?.text.length ?? 0, src.en?.text.length ?? 0);
  if (longest > max) parts.push(el('p', { class: 'source-note' }, 'The passage continues. ', link(src.link, 'Read all of it on Sefaria', { 'aria-label': `Read all of it on Sefaria: ${src.ref}` })));

  const credits: Child[] = [];
  if (src.he?.shown && !opts.hideHebrew) credits.push(creditLine('Hebrew', src.he));
  if (src.en?.shown) credits.push(creditLine('English', src.en));
  credits.push(link(src.link, 'Open on Sefaria', { 'aria-label': `Open on Sefaria: ${src.ref}` }));
  parts.push(el('p', { class: 'credit' }, credits));

  replace(body, parts);
}

/**
 * A collapsible passage. It asks Sefaria the first time it is opened.
 */
export function sourceBlock(ref: string, opts: SourceOptions = {}): HTMLDetailsElement {
  const body = el('div', { class: 'source-body' });
  const heRef = he('span', { class: 'source-heref' });
  const details = el('details', { class: 'source' },
    el('summary', null,
      el('span', { class: 'source-ref' }, ref),
      heRef,
      opts.label ? el('span', { class: 'source-label' }, opts.label) : null,
    ),
    body,
  );

  let state: 'idle' | 'loading' | 'done' = 'idle';
  const load = async () => {
    if (state !== 'idle') return;
    state = 'loading';
    replace(body, el('p', { class: 'loading' }, 'Asking Sefaria for this passage'));
    try {
      const src = await getText(ref, opts.preferEnglish);
      if (src.heRef) heRef.textContent = src.heRef;
      renderLoaded(body, src, opts);
      state = 'done';
    } catch (e) {
      state = 'idle';
      const message = e instanceof Error ? e.message : 'Something went wrong';
      replace(body,
        el('p', { class: 'failed' }, `${message}. `,
          el('button', { type: 'button', class: 'text-button', onclick: () => void load() }, 'Try again'),
          ' or ', link(refLink(ref), 'open it on Sefaria'), '.'));
    }
  };

  details.addEventListener('toggle', () => { if (details.open) void load(); });
  if (opts.open) { details.open = true; void load(); }
  return details;
}

/** A plain list of references that open on Sefaria. */
export function refList(refs: { ref: string; url?: string }[]): HTMLElement {
  return el('p', { class: 'ref-list' }, refs.map(r => link(refLink(r.ref), r.ref)));
}
