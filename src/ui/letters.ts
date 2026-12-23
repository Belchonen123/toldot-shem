// The cover: the name set in large letters. Each letter is a button that opens
// the Zohar's account of that letter coming before the Holy One.
import { baseLetter, letterInfo } from '../lib/hebrew';
import type { NameLayout } from '../lib/study';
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

let halos = 0;

/**
 * The ring of light behind the name: thin rays around a dark disc.
 * The rays fade toward their tips through a gradient on the stroke, and the
 * ring's glow is two wider, fainter rings. Neither needs a mask or a filter,
 * so a slow phone draws it once and only moves it as a layer afterwards.
 */
export function halo(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag: string, attrs: Record<string, string | number>) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  const id = `halo-fade-${++halos}`;
  const svg = make('svg', { viewBox: '-200 -200 400 400', class: 'halo', 'aria-hidden': 'true' }) as SVGSVGElement;

  const fade = make('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: 200 });
  for (const [offset, opacity] of [[0.46, 0.62], [0.6, 0.34], [0.72, 0.1], [0.8, 0]]) {
    fade.appendChild(make('stop', { offset, 'stop-color': '#e6be78', 'stop-opacity': opacity }));
  }
  const defs = make('defs', {});
  defs.appendChild(fade);

  // All 144 rays are one path: the same picture as 144 lines, and one thing to lay out instead of 144.
  const count = 144;
  let d = '';
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    // Ray length follows a fixed pattern, so the ring is the same on every visit.
    const len = 22 + 46 * Math.abs(Math.sin(i * 2.399963)) + (i % 9 === 0 ? 38 : 0);
    const r1 = 92, r2 = r1 + len;
    d += `M${(Math.cos(angle) * r1).toFixed(2)} ${(Math.sin(angle) * r1).toFixed(2)}L${(Math.cos(angle) * r2).toFixed(2)} ${(Math.sin(angle) * r2).toFixed(2)}`;
  }
  const rays = make('path', { class: 'halo-rays', d, stroke: `url(#${id})`, fill: 'none' });
  svg.append(defs, rays,
    make('circle', { r: 93.5, class: 'halo-glow wide' }),
    make('circle', { r: 91.5, class: 'halo-glow' }),
    make('circle', { r: 90, class: 'halo-ring' }));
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
      he('span', { class: 'panel-letter', 'aria-hidden': 'true' }, ch),   // the heading beside it names the letter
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

export function cover(study: NameLayout): HTMLElement {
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
    // The button is named in English, so it is marked as English; only the letter it shows is Hebrew.
    const b = el('button', {
      type: 'button', class: 'letter', lang: 'en', dataset: { letter: l.ch }, style: `--n:${n++}`,
      'aria-pressed': 'false',
      'aria-label': `${info?.en ?? l.ch}: what the Zohar says of this letter`,
      onclick: () => select(index),
    }, he('span', null, l.ch));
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
    el('p', { class: 'cover-print' }, 'A study of the name: its letters in the Zohar, its words through Tanakh, and the day it was given.'),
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
