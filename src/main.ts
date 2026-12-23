import './style.css';

import type { BirthInput } from './lib/calendar';
import { Lineage, type LineageData } from './lib/lineage';
import { leavePage } from './lib/sefaria';
import { buildStudy, cleanInput, layoutName, type StudyInput } from './lib/study';
import { linesOf } from './lib/stream';
import { Tanakh, type TanakhData } from './lib/tanakh';
import { breathe } from './lib/yield';
import type { ZoharSection } from './lib/zohar';
import { replace } from './ui/dom';
import { entryPage } from './ui/entry';
import { studyPage } from './ui/study';

const app = document.getElementById('app')!;
const BIRTH_KEY = 'toldot:birth';

interface Data { tanakh: Tanakh; lineage: LineageData; zohar: ZoharSection[] }
let dataPromise: Promise<Data> | null = null;

/** The one-file build carries its data in the page; the site fetches it. */
const carried = (window as unknown as { __TOLDOT_DATA__?: Record<string, unknown> }).__TOLDOT_DATA__;

async function json<T>(path: string): Promise<T> {
  if (carried?.[path]) return carried[path] as T;
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res.json() as Promise<T>;
}

/** The Tanakh index, built book by book while its file is still arriving. */
async function loadTanakh(): Promise<Tanakh> {
  const path = 'data/tanakh.json';
  if (carried?.[path]) return Tanakh.load(carried[path] as TanakhData, breathe);
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return Tanakh.stream(linesOf(res), breathe);
}

/** The Tanakh index and the two small tables. Loaded once, reused. */
function loadData(): Promise<Data> {
  dataPromise ??= Promise.all([
    loadTanakh(),
    json<LineageData>('data/lineage.json'),
    json<{ sections: ZoharSection[] }>('data/zohar-sections.json'),
  ]).then(([tanakh, lineage, z]) => ({ tanakh, lineage, zohar: z.sections }));
  dataPromise.catch(() => { dataPromise = null; });
  return dataPromise;
}

// ───────────── the address holds the name, never the birth date ─────────────

function readHash(): StudyInput | null {
  const m = /^#\/study\?(.*)$/.exec(location.hash);
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const input = cleanInput({ given: q.get('n') ?? '', parent: q.get('p') ?? '', link: q.get('k') === 'bat' ? 'bat' : 'ben', english: q.get('e') ?? '' });
  return input.given ? input : null;
}

function writeHash(input: StudyInput): string {
  const q = new URLSearchParams({ n: input.given });
  if (input.parent) q.set('p', input.parent);
  if (input.kin) q.set('k', input.kin);
  if (input.english) q.set('e', input.english);
  return `#/study?${q.toString()}`;
}

// Birth dates, each kept with the study it was entered for. Memory first, so a
// browser that blocks storage still shows the date; storage only survives a reload.
const births = new Map<string, BirthInput>();
const validBirth = (v: unknown): v is BirthInput => {
  const b = v as BirthInput | null;
  return !!b && Number.isInteger(b.year) && Number.isInteger(b.month) && Number.isInteger(b.day);
};
try {
  const saved = JSON.parse(sessionStorage.getItem(BIRTH_KEY) ?? '{}') as Record<string, unknown>;
  for (const [hash, b] of Object.entries(saved)) if (validBirth(b)) births.set(hash, b);
} catch { /* nothing saved, or storage is unavailable */ }

function readBirth(hash: string): BirthInput | null {
  return births.get(hash) ?? null;
}
function writeBirth(hash: string, b: BirthInput | null): void {
  if (b) births.set(hash, b); else births.delete(hash);
  try { sessionStorage.setItem(BIRTH_KEY, JSON.stringify(Object.fromEntries(births))); }
  catch { /* private mode: the date is kept until the tab is reloaded */ }
}

// ───────────────────────────── pages ─────────────────────────────

let last: StudyInput | null = null;

function showEntry(): void {
  document.body.dataset.page = 'entry';
  document.title = 'Toldot Shem: study a Hebrew name';
  replace(app, entryPage({
    initial: { ...(last ?? {}), birth: last ? readBirth(writeHash(last)) : null },
    onSubmit: v => {
      const hash = writeHash(cleanInput(v));
      writeBirth(hash, v.birth);
      if (location.hash === hash) void showStudy(); else location.hash = hash;
    },
  }));
  window.scrollTo(0, 0);
  warmSoon();
}

/**
 * Fetch the Tanakh index ahead of need, but not in competition with the first
 * paint: at the first touch or key press, or a few quiet seconds after the page
 * has loaded, whichever comes first.
 */
let warming = false;
function warmSoon(): void {
  if (warming) return;
  warming = true;
  const go = (): void => { void loadData().catch(() => undefined); };
  window.addEventListener('pointerdown', go, { once: true, passive: true });
  window.addEventListener('keydown', go, { once: true });
  const idle: (fn: () => void) => void = 'requestIdleCallback' in window ? fn => window.requestIdleCallback(fn) : fn => window.setTimeout(fn, 1);
  const later = (): void => { window.setTimeout(() => idle(go), 3500); };
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
}

let visits = 0;

async function showStudy(): Promise<void> {
  const input = readHash();
  if (!input) { showEntry(); return; }
  const visit = ++visits;
  last = input;
  document.body.dataset.page = 'study';

  // The name and its letters need no data, so they are on screen at once.
  const layout = layoutName(input);
  document.title = `${input.english || layout.full}: Toldot Shem`;
  const page = studyPage(layout, () => { location.hash = '#/'; });
  replace(app, page.node);
  window.scrollTo(0, 0);

  const open = async (): Promise<void> => {
    try {
      const data = await loadData();
      if (visit !== visits) return; // the person moved on
      // Working out the study and drawing it are separate turns, so neither holds the page long.
      await breathe();
      const study = buildStudy(data.tanakh, input);
      await breathe();
      if (visit !== visits) return;
      page.fill(study, {
        tanakh: data.tanakh,
        lineage: new Lineage(data.lineage),
        zoharSections: data.zohar,
        birth: readBirth(writeHash(input)),
      });
    } catch (e) {
      if (visit !== visits) return;
      page.fail(e instanceof Error ? e.message : 'The Tanakh index did not load', () => void open());
    }
  };
  await open();
}

function route(): void {
  visits++;    // whatever the last page was still waiting for is no longer wanted
  leavePage(); // requests the last page still had waiting are not worth sending
  if (readHash()) void showStudy(); else showEntry();
}

window.addEventListener('hashchange', route);
// Reading this file and drawing the first page are two turns, not one long one.
void breathe().then(route);
