// The study page: the cover with its letters, then the report.
import type { BirthInput } from '../lib/calendar';
import type { Lineage } from '../lib/lineage';
import { onThrottle, type Topic } from '../lib/sefaria';
import type { Study } from '../lib/study';
import type { Tanakh } from '../lib/tanakh';
import type { ZoharSection } from '../lib/zohar';
import { el, he } from './dom';
import { cover } from './letters';
import { birthSection, meetings, method, nameVerse, wholeName } from './sections';
import { unitSection, type Ctx } from './unit';

export interface StudyDeps {
  tanakh: Tanakh;
  lineage: Lineage;
  zoharSections: ZoharSection[];
  birth: BirthInput | null;
  onNew: () => void;
}

/** Stops the previous study page listening for Sefaria's pauses. */
let stopListening: (() => void) | null = null;

export function studyPage(study: Study, deps: StudyDeps): HTMLElement {
  const watchers: (() => void)[] = [];
  const ctx: Ctx = {
    tanakh: deps.tanakh,
    lineage: deps.lineage,
    study,
    resolved: new Map<string, Topic>(),
    onResolved: () => watchers.forEach(fn => fn()),
    watch: fn => { watchers.push(fn); },
  };

  const copied = el('span', { class: 'copied', role: 'status' });
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); copied.textContent = 'Link copied'; }
    catch { copied.textContent = 'Copy the address from the browser bar'; }
    setTimeout(() => { copied.textContent = ''; }, 2600);
  };

  const bar = el('header', { class: 'bar' },
    el('a', { class: 'brand', href: '#/', onclick: (e: Event) => { e.preventDefault(); deps.onNew(); } },
      el('span', null, 'Toldot Shem'), he('span', null, 'תולדות שם')),
    el('div', { class: 'bar-actions' },
      copied,
      el('button', { type: 'button', class: 'bar-button', onclick: () => void copy() }, 'Copy link'),
      el('button', { type: 'button', class: 'bar-button', onclick: () => window.print() }, 'Print or save as PDF'),
      el('button', { type: 'button', class: 'bar-button strong', onclick: deps.onNew }, 'Study another name'),
    ),
  );

  // Sefaria sometimes asks for a pause; say so instead of looking stuck.
  const notice = el('p', { class: 'throttle', role: 'status', hidden: true });
  let noticeTimer = 0;
  stopListening?.();
  stopListening = onThrottle(ms => {
    if (!notice.isConnected) return;
    notice.hidden = false;
    notice.textContent = `Sefaria asked for a short pause. The remaining passages will arrive in about ${Math.ceil(ms / 1000)} seconds, a little more slowly.`;
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => { notice.hidden = true; }, ms + 4000);
  });

  const units = study.units.map(u => unitSection(u, ctx, u.key));
  const meet = meetings(ctx);
  if (meet) ctx.watch(meet.refresh);
  const birth = deps.birth ? birthSection(study, deps.birth, deps.zoharSections) : null;

  const nav: [string, HTMLElement | string][] = [
    ['#letters', 'The letters'],
    ['#whole', 'The whole name'],
    ...study.units.map(u => [`#${u.key}`, he('span', null, u.label)] as [string, HTMLElement]),
  ];
  if (meet) nav.push(['#together', 'Where the names meet']);
  nav.push(['#verse', 'A verse for the name']);
  if (birth) nav.push(['#birth', 'The day of birth']);
  nav.push(['#method', 'How it was checked']);

  // Scroll to a section and take keyboard focus there too, so the next Tab continues from it.
  const jump = (hash: string) => (e: Event) => {
    e.preventDefault();
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  };

  const page = el('div', { class: 'study' },
    el('a', { class: 'skip', href: '#whole', onclick: jump('#whole') }, 'Skip the letters and go to the report'),
    bar,
    notice,
    cover(study),
    el('div', { class: 'report' },
      el('nav', { class: 'rail', 'aria-label': 'Sections of this study' },
        el('ol', null, nav.map(([href, label]) => el('li', null, el('a', { href, onclick: jump(href) }, label))))),
      el('main', { class: 'paper' },
        wholeName(study, deps.tanakh),
        units,
        meet?.node,
        nameVerse(ctx),
        birth ?? el('section', { id: 'birth', class: 'birth invite' },
          el('p', { class: 'kicker' }, 'The calendar'),
          el('h2', null, 'The day of birth'),
          el('p', null, 'Add a date of birth on the first page to see the Hebrew date, the Torah portion of that week, how the Zohar opens that portion, and the Hebrew birthday in coming years. The date stays on this device.'),
          el('p', null, el('button', { type: 'button', class: 'quiet-button', onclick: deps.onNew }, 'Add a date of birth'))),
        method(ctx),
        el('footer', { class: 'colophon' },
          el('p', null, he('span', null, study.full)),
          el('p', null, 'Toldot Shem. Texts from Sefaria; dates from Hebcal. Free and open source.'))),
    ),
  );

  // Clicking a "jump" link inside the report scrolls to its section.
  page.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('a.jump');
    if (a) jump(a.getAttribute('href') ?? '#')(e);
  });
  return page;
}
