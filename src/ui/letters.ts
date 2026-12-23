// The cover: the name set in large letters. Each letter is a button that opens
// the Zohar's account of that letter coming before the Holy One.
import { baseLetter, letterInfo } from '../lib/hebrew';
import type { Study } from '../lib/study';
import { ZOHAR_ENGLISH_EDITION, ZOHAR_LETTERS_OPENING, zoharLetter } from '../lib/zohar';
import { el, he, replace, type Child } from './dom';
import { sourceBlock } from './source';

/**
 * Play the entrance once. Content is hidden only for the instant before the
 * first painted frame; if no frame comes (a background tab), it simply shows.
 */
export function reveal(stage: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stage.classList.add('pre');
  let done = false;
  const show = (still: boolean) => {
    if (done) return;
    done = true;
    stage.classList.toggle('still', still);
    stage.classList.remove('pre');
  };
  requestAnimationFrame(() => requestAnimationFrame(() => show(false)));
  window.setTimeout(() => show(true), 1200);
}

/** The ring of light behind the name: thin rays around a dark disc. */
export function halo(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-200 -200 400 400');
  svg.setAttribute('class', 'halo');
  svg.setAttribute('aria-hidden', 'true');
  const rays = document.createElementNS(NS, 'g');
  rays.setAttribute('class', 'halo-rays');
  const count = 144;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    // Ray length follows a fixed pattern, so the ring is the same on every visit.
    const len = 22 + 46 * Math.abs(Math.sin(i * 2.399963)) + (i % 9 === 0 ? 38 : 0);
    const r1 = 92, r2 = r1 + len;
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', (Math.cos(a) * r1).toFixed(2));
    line.setAttribute('y1', (Math.sin(a) * r1).toFixed(2));
    line.setAttribute('x2', (Math.cos(a) * r2).toFixed(2));
    line.setAttribute('y2', (Math.sin(a) * r2).toFixed(2));
    line.setAttribute('style', `--i:${i}`);
    rays.appendChild(line);
  }
  const ring = document.createElementNS(NS, 'circle');
  ring.setAttribute('r', '90');
  ring.setAttribute('class', 'halo-ring');
  svg.append(rays, ring);
  return svg;
}

function letterPanel(ch: string): Child[] {
  const info = letterInfo(ch);
  const z = zoharLetter(ch);
  if (!info || !z) return [el('p', null, 'Choose a letter of the name.')];
  const isFinal = baseLetter(ch) !== ch;
  const sharedWith = z.shared ? letterInfo(z.shared) : undefined;

  return [
    el('div', { class: 'panel-head' },
      he('span', { class: 'panel-letter' }, ch),
      el('div', null,
        el('h2', { class: 'panel-title' }, `${info.en}`, he('span', { class: 'panel-he' }, info.he)),
        el('p', { class: 'panel-meta' },
          `Numbered ${info.value}.`,
          isFinal ? ` Written here in its final form; the Zohar speaks of the letter ${info.letter}.` : '',
          sharedWith ? ` In this passage ${info.en} has no plea of her own and is answered beside ${sharedWith.en}.` : ''),
      ),
    ),
    el('dl', { class: 'plea' },
      el('dt', null, 'What the letter says'),
      el('dd', null, z.plea),
      el('dt', null, 'What she is told'),
      el('dd', null, z.answer),
    ),
    el('p', { class: 'panel-note' },
      'These two lines are adapted from the 1933 Soncino translation. The passage itself, as Sefaria holds it:'),
    ...z.refs.map((ref, i) => sourceBlock(ref, { open: i === 0, preferEnglish: ZOHAR_ENGLISH_EDITION, maxSegments: 2 })),
  ];
}

export function cover(study: Study): HTMLElement {
  const panel = el('div', { class: 'letter-panel', 'aria-live': 'polite' });
  const buttons: HTMLButtonElement[] = [];

  const select = (index: number) => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    const ch = buttons[index]?.dataset.letter ?? '';
    // Light every place the same letter stands in the name.
    buttons.forEach(b => b.classList.toggle('same', baseLetter(b.dataset.letter ?? '') === baseLetter(ch)));
    replace(panel, letterPanel(ch));
  };

  // Words stay whole; the name wraps between words only.
  const words: HTMLElement[] = [];
  let current: HTMLElement | null = null;
  let currentRole = '';
  let n = 0;
  for (const l of study.letters) {
    if (l.role === 'space') { current = null; continue; }
    if (!current || currentRole !== l.role) {
      current = he('span', { class: `word word-${l.role}` });
      currentRole = l.role;
      words.push(current);
    }
    const info = letterInfo(l.ch);
    const index = buttons.length;
    const b = he('button', {
      type: 'button', class: 'letter', dataset: { letter: l.ch }, style: `--n:${n++}`,
      'aria-pressed': 'false',
      'aria-label': `${info?.en ?? l.ch}: what the Zohar says of this letter`,
      onclick: () => select(index),
    }, l.ch);
    buttons.push(b);
    current.appendChild(b);
  }

  const english = study.input.english;
  const parentWords = words.filter(w => !w.classList.contains('word-given'));
  const stage = el('div', { class: 'cover-stage' },
    halo(),
    he('h1', { class: 'name', 'aria-label': study.full },
      el('span', { class: 'name-line name-given' }, words.filter(w => w.classList.contains('word-given'))),
      parentWords.length ? el('span', { class: 'name-line name-parent' }, parentWords) : null),
  );
  reveal(stage);
  const node = el('section', { class: 'cover', id: 'letters' },
    stage,
    english ? el('p', { class: 'name-english' }, english) : null,
    el('p', { class: 'cover-hint' },
      'Choose a letter. The Zohar tells how each one came before the Holy One, asking that the world be created through her.'),
    panel,
    el('p', { class: 'cover-foot' },
      'The account opens at ', el('span', { class: 'nowrap' }, ZOHAR_LETTERS_OPENING),
      ' and is told in the name of Rav Hamnuna the Elder.'),
  );
  if (buttons.length) select(0);
  return node;
}
