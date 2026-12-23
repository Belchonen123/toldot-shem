// One word (or the full given name as a phrase): where it stands in Tanakh,
// who carried it, and where the Zohar and the Sages speak of it.
import { CONNECTORS, hebrewNumeral, hebrewWords } from '../lib/hebrew';
import { prettySlug, type Lineage } from '../lib/lineage';
import { getFeaturedSources, getTopic, lookupName, search, searchLink, topicLink, type Topic } from '../lib/sefaria';
import type { Study, Unit } from '../lib/study';
import { union, type Tanakh } from '../lib/tanakh';
import { el, he, link, plural, replace, richText, type Child } from './dom';
import { sourceBlock } from './source';

export interface Ctx {
  tanakh: Tanakh;
  lineage: Lineage;
  study: Study;
  resolved: Map<string, Topic>;     // unit label -> the Sefaria topic found for it
  onResolved: () => void;           // called whenever a topic or a line grows
  watch: (fn: () => void) => void;  // run fn each time that happens
}

const loading = (text: string) => el('p', { class: 'loading' }, text);
const failed = (e: unknown, retry: () => void) =>
  el('p', { class: 'failed' }, `${e instanceof Error ? e.message : 'Something went wrong'}. `,
    el('button', { type: 'button', class: 'text-button', onclick: retry }, 'Try again'));

// ─────────────────────────── Tanakh ───────────────────────────

/** Verses by book: one thin bar per book, with a readout and a table view. */
function bookChart(t: Tanakh, counts: number[], word: string): HTMLElement {
  const max = Math.max(...counts);
  const top = counts.indexOf(max);
  const readout = el('p', { class: 'chart-readout' });
  const rest = () => { readout.textContent = `Most often in ${t.bookNames[top].en}: ${plural(max, 'verse')}`; };
  rest();

  // One column per book. A book that has the word is a button; an empty book is only a gap
  // in the picture, so a keyboard or a screen reader meets the few books that matter, not all 39.
  const cols: HTMLButtonElement[] = [];
  const columns = counts.map((n, i) => {
    const b = t.bookNames[i];
    const first = i === 0 || t.bookNames[i - 1].sec !== b.sec;
    const show = () => { readout.textContent = `${b.en}: ${n === 0 ? 'no verses' : plural(n, 'verse')}`; };
    const cls = `col${n === 0 ? ' empty' : ''}${first && i > 0 ? ' shelf-start' : ''}${i === top ? ' top' : ''}`;
    if (n === 0) return el('span', { class: cls, 'aria-hidden': 'true', onmouseenter: show, onmouseleave: rest });
    const col = el('button', {
      type: 'button', class: cls,
      style: `--h:${Math.max(6, Math.round((n / max) * 100))}%`,
      tabindex: i === top ? '0' : '-1',
      'aria-label': `${b.en}: ${plural(n, 'verse')}`,
      onmouseenter: show, onfocus: show, onmouseleave: rest, onblur: rest,
    }, el('span', null));
    cols.push(col);
    return col;
  });
  const move = (e: KeyboardEvent) => {
    const at = cols.indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    const to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? cols.length - 1 : -1;
    if (to < 0 || to >= cols.length) return;
    e.preventDefault();
    cols[at].tabIndex = -1;
    cols[to].tabIndex = 0;
    cols[to].focus();
  };
  const bars = el('div', {
    class: 'bars', role: 'group', onkeydown: move,
    'aria-label': 'Verses with this word, book by book. The left and right arrow keys move between the books that have it.',
  }, columns);

  const shelf = (sec: string, label: string) =>
    el('span', { style: `flex:${t.bookNames.filter(b => b.sec === sec).length}` }, label);

  const rows = counts.map((n, i) => ({ n, b: t.bookNames[i] })).filter(r => r.n > 0);
  return el('figure', { class: 'chart' },
    el('figcaption', null, 'Verses with ', he('span', null, word), ' in each of the 39 books, in the order of the Tanakh'),
    readout,
    bars,
    el('div', { class: 'shelves', 'aria-hidden': 'true' }, shelf('Torah', 'Torah'), shelf('Prophets', 'Prophets'), shelf('Writings', 'Writings')),
    el('details', { class: 'table-view' },
      el('summary', null, 'Show these counts as a table'),
      el('table', null,
        el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'Book'), el('th', { scope: 'col' }, 'Verses'))),
        el('tbody', null, rows.map(r => el('tr', null, el('th', { scope: 'row' }, r.b.en, ' ', he('span', null, r.b.he)), el('td', null, r.n)))))),
  );
}

/** Every verse, grouped by book, each one a link to Sefaria. */
function verseIndex(t: Tanakh, ids: number[]): HTMLElement {
  const groups = new Map<string, { label: string; links: Child[] }>();
  for (const id of ids) {
    const r = t.ref(id);
    let g = groups.get(r.bookEn);
    if (!g) { g = { label: r.bookEn, links: [] }; groups.set(r.bookEn, g); }
    g.links.push(link(`https://www.sefaria.org/${r.url}`, `${r.chapter}:${r.verse}`, { 'aria-label': `${r.bookEn} ${r.chapter}:${r.verse}` }));
  }
  return el('dl', { class: 'verse-index' }, [...groups.values()].flatMap(g => [el('dt', null, g.label), el('dd', null, g.links)]));
}

/** A closed panel whose contents are built the first time it is opened (or printed). */
function lazyDetails(summary: string, build: () => Child[]): HTMLDetailsElement {
  const body = el('div');
  const details = el('details', { class: 'more' }, el('summary', null, summary), body);
  let built = false;
  details.addEventListener('toggle', () => {
    if (!details.open || built) return;
    built = true;
    replace(body, build());
  });
  return details;
}

function tanakhBlock(unit: Unit, ctx: Ctx): Child[] {
  const t = ctx.tanakh;
  const n = unit.verses.length;
  const word = () => he('strong', null, unit.label);
  const out: Child[] = [el('h3', null, 'In Tanakh')];

  if (unit.kind === 'phrase') {
    out.push(el('p', null,
      n === 0
        ? ['The words ', word(), ' never stand side by side as a phrase in Tanakh.']
        : ['The words ', word(), ` stand side by side in ${plural(n, 'verse')} of Tanakh.`]));
    unit.verses.slice(0, 3).forEach((id, i) => out.push(sourceBlock(t.ref(id).ref, { open: i === 0, mark: unit.words })));
    if (unit.plural) {
      const p = unit.plural;
      out.push(el('p', null,
        'The plural, ', he('strong', null, p.label), ', ',
        p.verses.length === 0 ? 'does not appear either.' : `appears in ${plural(p.verses.length, 'verse')}, said of a whole people:`));
      p.verses.slice(0, 4).forEach((id, i) => out.push(sourceBlock(t.ref(id).ref, { open: i < 2, mark: hebrewWords(p.label) })));
    }
    return out;
  }

  const prefixedIds = union(unit.prefixed.map(f => f.verses));
  const extra = prefixedIds.filter(id => !unit.verses.includes(id)).length;
  const books = unit.byBook.filter(c => c > 0).length;

  out.push(el('p', null,
    n === 0
      ? ['As a separate word, ', word(), ' does not appear in Tanakh.']
      : ['As a separate word, ', word(), ` stands in ${plural(n, 'verse')} of Tanakh, across ${plural(books, 'book')}.`],
    unit.prefixed.length
      ? [' With a prefix attached it appears in ', plural(extra, 'more verse', 'more verses'), ': ',
        unit.prefixed.slice(0, 6).flatMap((f, i) => [i ? ', ' : '', he('span', null, f.form), ` (${f.verses.length})`]),
        unit.prefixed.length > 6 ? ` and ${unit.prefixed.length - 6} other forms.` : '.']
      : null));

  if (n > 0) out.push(bookChart(t, unit.byBook, unit.label));

  if (unit.first) {
    out.push(
      el('p', { class: 'lead-in' }, n > 0 ? 'Where the word first stands:' : 'Its first appearance with a prefix:'),
      sourceBlock(unit.first.ref, { open: true, mark: unit.words }));
  }
  if (n > 1) out.push(lazyDetails(`All ${n} verses`, () => [verseIndex(t, unit.verses)]));
  if (unit.prefixed.length) {
    out.push(lazyDetails(`The ${plural(unit.prefixed.length, 'prefixed form')}, verse by verse`, () => [
      el('p', { class: 'fine' }, 'A prefix search matches by spelling, so an unrelated word that happens to end the same way can appear here. Each verse is linked so you can check it.'),
      unit.prefixed.map(f => el('div', { class: 'form-group' }, he('h4', null, f.form), verseIndex(t, f.verses))),
    ]));
  }
  return out;
}

// ─────────────────────── the person and the line ───────────────────────

function lineView(slug: string, ctx: Ctx, state: { all: boolean }): Child[] {
  const chain = ctx.lineage.ancestors(slug);
  if (chain.length === 0) return [];
  const mine = new Map([...ctx.resolved].map(([label, t]) => [t.slug, label]));
  const item = (g: (typeof chain)[number]) =>
    el('li', { class: mine.has(g.slug) ? 'in-name' : null },
      link(topicLink(g.slug), [el('span', null, g.en), g.he ? he('span', null, g.he) : null]),
      g.with ? el('span', { class: 'with' }, ` and ${g.with.en}`) : null,
      mine.has(g.slug) ? el('span', { class: 'in-name-note' }, ' (also in this name)') : null);

  const self = ctx.lineage.name(slug);
  const last = chain[chain.length - 1];
  const head = el('p', { class: 'lead-in' },
    `The line Sefaria records above ${self.en}: ${plural(chain.length, 'generation')}, reaching ${last.en}.`);

  if (state.all || chain.length <= 12) return [head, el('ol', { class: 'line' }, chain.map(item))];
  const keep = new Set<number>([0, 1, 2, 3, chain.length - 2, chain.length - 1]);
  chain.forEach((g, i) => { if (mine.has(g.slug)) keep.add(i); });
  const list = el('ol', { class: 'line' });
  const showAll = () => { state.all = true; replace(list, chain.map(item)); toggle.remove(); };
  const toggle = el('button', { type: 'button', class: 'text-button', onclick: showAll }, `Show all ${chain.length} generations`);
  let gap = false;
  chain.forEach((g, i) => {
    if (keep.has(i)) { list.appendChild(item(g)); gap = false; }
    else if (!gap) { list.appendChild(el('li', { class: 'gap', 'aria-hidden': 'true' }, '…')); gap = true; }
  });
  return [head, list, toggle];
}

function topicBlock(unit: Unit, ctx: Ctx): HTMLElement {
  const host = el('div', { class: 'async' });
  const t = ctx.tanakh;

  /** Everything that does not change is built once; the family and the line are redrawn as they grow. */
  const render = (topic: Topic, others: { slug: string; title: string }[]): (() => void) => {
    const spellings = [...new Set(topic.heTitles.flatMap(s => { const w = hebrewWords(s); return w.length === 1 ? w : []; }))]
      .filter(w => w !== unit.label && !CONNECTORS.has(w))
      .map(w => ({ w, n: t.word(w).length }))
      .filter(s => s.n > 0)
      .sort((a, b) => b.n - a.n);

    const familyHost = el('div');
    const lineHost = el('div');
    const lineState = { all: false };
    const redraw = () => {
      const names = (list: { slug: string; en: string; he: string }[]) =>
        list.flatMap((p, i) => [i ? ', ' : '', link(topicLink(p.slug), ctx.lineage.has(p.slug) ? ctx.lineage.name(p.slug).en : p.en)]);
      const family: Child[] = [];
      if (topic.parents.length) family.push(el('div', null, el('dt', null, topic.parents.length > 1 ? 'Parents' : 'Parent'), el('dd', null, names(topic.parents))));
      if (topic.spouses.length) family.push(el('div', null, el('dt', null, 'Married to'), el('dd', null, names(topic.spouses))));
      if (topic.children.length) family.push(el('div', null, el('dt', null, topic.children.length > 1 ? 'Children' : 'Child'), el('dd', null, names(topic.children))));
      if (topic.siblings.length) family.push(el('div', null, el('dt', null, topic.siblings.length > 1 ? 'Siblings' : 'Sibling'), el('dd', null, names(topic.siblings))));
      replace(familyHost, family.length ? el('dl', { class: 'family' }, family) : null);
      replace(lineHost, topic.isPerson ? lineView(topic.slug, ctx, lineState) : null);
    };

    const featured = el('div', { class: 'featured' });
    const loadFeatured = async () => {
      replace(featured, loading('Asking Sefaria for its titled sources (a large download)'));
      try {
        const list = await getFeaturedSources(topic.slug);
        replace(featured, list.length
          ? list.map(s => el('div', { class: 'featured-item' },
            el('h4', null, s.title),
            sourceBlock(s.ref, { mark: unit.words })))
          : el('p', { class: 'fine' }, 'Sefaria has not titled any sources for this topic yet.'));
      } catch (e) { replace(featured, failed(e, () => void loadFeatured())); }
    };
    replace(featured, el('button', { type: 'button', class: 'quiet-button', onclick: () => void loadFeatured() },
      `Show sources Sefaria’s editors have titled for ${topic.en}`));

    replace(host,
      el('h3', null, topic.isPerson ? 'Who carried the name' : 'What the name names'),
      el('p', { class: 'topic-title' }, he('span', null, topic.he), ' ', el('span', null, topic.en)),
      topic.description
        ? el('blockquote', { class: 'topic-desc' }, el('p', null, richText(topic.description)),
          el('footer', null, link(topicLink(topic.slug), 'Sefaria topic page', { 'aria-label': `Sefaria topic page: ${topic.en}` }),
            topic.numSources ? `, ${plural(topic.numSources, 'source')} gathered there` : ''))
        : el('p', null, link(topicLink(topic.slug), `${topic.en} on Sefaria`)),
      others.length
        ? el('p', { class: 'fine' }, 'Sefaria lists more than one topic under this spelling. Also: ', others.flatMap((o, i) => [i ? ', ' : '', link(topicLink(o.slug), prettySlug(o.slug))]), '.')
        : null,
      spellings.length
        ? el('p', null, 'Other spellings Sefaria lists for the same name, counted the same way: ',
          spellings.flatMap((s, i) => [i ? ', ' : '', he('span', null, s.w), ` ${plural(s.n, 'verse')}`]), '.')
        : null,
      familyHost,
      lineHost,
      featured,
    );
    redraw();
    return redraw;
  };

  const run = async () => {
    replace(host, loading('Looking the name up on Sefaria'));
    try {
      const matches = await lookupName(unit.label);
      if (matches.length === 0) {
        replace(host,
          el('h3', null, 'Who carried the name'),
          el('p', null, 'Sefaria has no topic page under exactly this spelling. Names from later generations often have none; the passages below still show where the spelling appears.'));
        return;
      }
      const topic = await getTopic(matches[0].slug);
      const others = matches.slice(1);
      ctx.resolved.set(unit.label, topic);
      const note = (tp: Topic) => ctx.lineage.add(tp.slug, { en: tp.en, he: tp.he, g: tp.gender, parents: tp.parents });
      note(topic);
      ctx.watch(render(topic, others)); // redrawn whenever any line or topic on the page grows
      ctx.onResolved();
      if (!topic.isPerson) return;
      // Walk up the line one person at a time until Sefaria records no parent.
      for (let i = 0; i < 120; i++) {
        if (!host.isConnected) return; // the reader moved on
        const open = ctx.lineage.openEnd(topic.slug);
        if (!open) break;
        try { note(await getTopic(open)); }
        catch { const n = ctx.lineage.name(open); ctx.lineage.add(open, { en: n.en, he: n.he, parents: [] }); }
        ctx.onResolved();
      }
    } catch (e) {
      replace(host, el('h3', null, 'Who carried the name'), failed(e, () => void run()));
    }
  };
  void run();
  return host;
}

// ─────────────────────── the Zohar and the Sages ───────────────────────

interface Shelf { title: string; path: string; note?: string; openFirst?: boolean }

const SHELVES: Shelf[] = [
  { title: 'In the Zohar', path: 'Kabbalah/Zohar/Zohar', openFirst: true },
  { title: 'In the Mishnah', path: 'Mishnah' },
  { title: 'In the Babylonian Talmud', path: 'Talmud/Bavli' },
  { title: 'In Midrash', path: 'Midrash' },
];

function shelfBlock(unit: Unit, shelf: Shelf, sectionId: string, index: number): HTMLElement {
  const host = el('div', { class: 'async shelf' });
  // Every word has an "In the Zohar" shelf with a "see every match" link. Each link is named by
  // its own words, then its shelf, then its word, so no two are spoken alike.
  const headingId = `${sectionId}-shelf-${index}`;
  const moreId = `${headingId}-more`;
  const heading = () => el('h3', { id: headingId }, shelf.title);
  const run = async () => {
    replace(host, heading(), loading('Searching Sefaria for this spelling'));
    try {
      const res = await search(unit.label, shelf.path, 30);
      const more = link(searchLink(unit.label, shelf.path), 'See every match on Sefaria', { id: moreId, 'aria-labelledby': `${moreId} ${headingId} ${sectionId}-word` });
      if (res.hits.length === 0) {
        replace(host, heading(),
          el('p', { class: 'none' }, 'Sefaria’s search finds no passage with exactly this spelling here.'));
        return;
      }
      const shown = res.hits.slice(0, 5);
      replace(host,
        heading(),
        el('p', { class: 'lead-in' },
          res.hits.length > shown.length
            ? `The ${shown.length} passages Sefaria ranks first. `
            : `${plural(shown.length, 'passage')} found. `,
          res.hits.length > shown.length ? more : null),
        shown.map((h, i) => sourceBlock(h.ref, { open: Boolean(shelf.openFirst) && i === 0, mark: unit.words })));
    } catch (e) {
      replace(host, heading(), failed(e, () => void run()));
    }
  };
  void run();
  return host;
}

// ─────────────────────────── the section ───────────────────────────

export function unitSection(unit: Unit, ctx: Ctx, id: string): HTMLElement {
  const kicker = unit.role === 'given'
    ? (unit.kind === 'phrase' ? 'The given name, whole' : 'From the given name')
    : 'From the parent’s name';
  return el('section', { class: 'unit', id },
    el('header', { class: 'unit-head' },
      el('p', { class: 'kicker' }, kicker),
      he('h2', { class: 'unit-word', id: `${id}-word` }, unit.label),
      el('p', { class: 'unit-meta' }, `The letters add up to ${unit.gematria} (`, he('span', null, hebrewNumeral(unit.gematria)), ').'),
    ),
    tanakhBlock(unit, ctx),
    topicBlock(unit, ctx),
    SHELVES.map((s, i) => shelfBlock(unit, s, id, i)),
  );
}
