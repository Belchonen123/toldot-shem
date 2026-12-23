// Sefaria client. Every call goes through one queue: one request at a time,
// spaced out, retried on a busy server, and cached for the session.
import { mayDisplay } from './license';
import { stripMarks } from './hebrew';
import { prettySlug } from './lineage';

export const SEFARIA = 'https://www.sefaria.org';
export const COMMERCIAL = import.meta.env?.VITE_COMMERCIAL === 'true';

const RETRIES = 3;
const TIMEOUT_MS = 15000;

// Pacing. Sefaria answers 429 when requests arrive in a burst; when it does,
// the whole queue rests and then runs more slowly for the rest of the visit.
const pace = { gap: 300, slowGap: 900, busyWait: 900, limitWait: 5000, downFor: 8000 };
/** Tests shorten the waits. */
export function setPacing(p: Partial<typeof pace>): void { Object.assign(pace, p); }

type ThrottleListener = (resumeInMs: number) => void;
const throttleListeners = new Set<ThrottleListener>();
/** Called when Sefaria asks for a pause, with how long the queue will rest. */
export function onThrottle(fn: ThrottleListener): () => void {
  throttleListeners.add(fn);
  return () => throttleListeners.delete(fn);
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
let fetcher: Fetcher = (url, init) => fetch(url, init);
/** Tests swap in a fake network. */
export function setFetcher(f: Fetcher): void { fetcher = f; memory.clear(); gap = pace.gap; downUntil = 0; }

const memory = new Map<string, unknown>();
let tail: Promise<unknown> = Promise.resolve();
let lastCall = 0;
let calls = 0;
let gap = pace.gap;
let visit = 0;
let downUntil = 0; // after the network has failed a request outright, the rest fail at once until this time

/**
 * Call when the reader moves to another page: requests still waiting in the
 * queue for the old page are dropped instead of being sent.
 */
export function leavePage(): void { visit++; }
export const callCount = (): number => calls;

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

function readStore(key: string): unknown {
  try { const v = sessionStorage.getItem(key); return v ? JSON.parse(v) : undefined; } catch { return undefined; }
}
function writeStore(key: string, value: unknown): void {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or unavailable */ }
}

export class SefariaError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

async function request<T>(key: string, url: string, init?: RequestInit, persist = true): Promise<T> {
  if (memory.has(key)) return memory.get(key) as T;
  const stored = persist ? readStore(key) : undefined;
  if (stored !== undefined) { memory.set(key, stored); return stored as T; }

  const asked = visit;
  const run = async (): Promise<T> => {
    if (memory.has(key)) return memory.get(key) as T;
    if (asked !== visit) throw new SefariaError('The reader left this page');
    const unreachable = () => new SefariaError('Could not reach Sefaria. Check the connection');
    if (Date.now() < downUntil) throw unreachable();
    let lastError: SefariaError = new SefariaError('Sefaria did not answer');
    let network = false;
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      let limited = false;
      network = false;
      const wait = lastCall + gap - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall = Date.now();
      calls++;
      try {
        const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
        const res = await fetcher(url, signal ? { ...init, signal } : init);
        if (res.ok) {
          const text = await res.text();
          let data: unknown;
          try { data = JSON.parse(text); } catch { throw new SefariaError('Sefaria sent a page instead of data', res.status); }
          if (data && typeof data === 'object' && 'error' in data && Object.keys(data).length === 1) {
            throw new SefariaError(String((data as { error: unknown }).error), 404);
          }
          memory.set(key, data);
          if (persist) writeStore(key, data);
          return data as T;
        }
        limited = res.status === 429;
        lastError = new SefariaError(limited ? 'Sefaria is receiving too many requests right now' : `Sefaria answered ${res.status}`, res.status);
        if (!limited && res.status < 500) break; // a refusal will not change on a second try
      } catch (e) {
        if (e instanceof SefariaError && e.status === 404) throw e;
        network = !(e instanceof SefariaError);
        lastError = e instanceof SefariaError ? e : unreachable();
      }
      if (attempt < RETRIES) {
        const rest = (limited ? pace.limitWait : pace.busyWait) * 2 ** attempt;
        if (limited) { gap = pace.slowGap; throttleListeners.forEach(fn => fn(rest)); }
        await sleep(rest);
      }
    }
    // The network itself failed: spare every waiting request the same slow discovery.
    if (network) downUntil = Date.now() + pace.downFor;
    throw lastError;
  };
  const p = tail.then(run, run);
  tail = p.catch(() => undefined);
  return p;
}

const get = <T>(path: string, persist = true) => request<T>('sef:' + path, SEFARIA + path, undefined, persist);

/** Sefaria URL form of a reference: "Isaiah 51:3" -> "Isaiah.51.3". */
export function refToUrl(ref: string): string {
  return ref.replace(/ /g, '_').replace(/:/g, '.');
}
export const refLink = (ref: string): string => `${SEFARIA}/${encodeURI(refToUrl(ref))}`;
export const topicLink = (slug: string): string => `${SEFARIA}/topics/${encodeURIComponent(slug)}`;

// ───────────────────────── names and topics ─────────────────────────

export interface NameMatch { slug: string; title: string; type: string }

interface NameResponse {
  is_ref: boolean;
  completion_objects?: { title: string; type: string; key: string | string[]; is_primary?: boolean }[];
}

const EPITHETS = new Set(['המלך', 'המלכה', 'הנביא', 'הנביאה', 'הכהן', 'אבינו', 'אמנו', 'רבנו', 'הצדיק', 'הזקן']);

/**
 * Does a Sefaria title name this person? Sefaria often adds a parent or a
 * title to a name: לבן בן בתואל, המלך מנשה. Those still match לבן and מנשה.
 * A name that only appears as somebody's parent (רחל בת לבן for לבן) does not.
 */
/** The name alone from a Sefaria title: דוד המלך -> דוד, לבן בן בתואל -> לבן. */
export function ownName(title: string): string {
  const t = stripMarks(title).replace(/[^\u05D0-\u05EA ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.split(/ (?:בן|בת|בר) /)[0].split(' ').filter(w => !EPITHETS.has(w)).join(' ');
}

export function titleNames(title: string, name: string, person: boolean): boolean {
  const clean = (s: string) => stripMarks(s).replace(/[^\u05D0-\u05EAA-Za-z ]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const t = clean(title), n = clean(name);
  if (t === n) return true;
  if (!person) return false;
  const own = t.split(/ (?:בן|בת|בר) /)[0];
  return own.split(' ').filter(w => !EPITHETS.has(w)).join(' ') === n;
}

/**
 * Topics on Sefaria whose title names exactly this name. People come first.
 * Authors are left out: a study of a name starts from Tanakh and the Sages.
 */
export async function lookupName(name: string): Promise<NameMatch[]> {
  const d = await get<NameResponse>(`/api/name/${encodeURIComponent(name)}?limit=24`);
  const rank = (t: string) => (t === 'PersonTopic' ? 0 : 1);
  return (d.completion_objects ?? [])
    .filter(o => (o.type === 'PersonTopic' || o.type === 'Topic') && typeof o.key === 'string')
    .filter(o => titleNames(o.title, name, o.type === 'PersonTopic'))
    .map(o => ({ slug: o.key as string, title: o.title, type: o.type }))
    .sort((a, b) => rank(a.type) - rank(b.type));
}

/** Hebrew spellings Sefaria suggests for a name typed in English. */
export async function suggestHebrew(english: string): Promise<{ he: string; en: string; slug: string }[]> {
  const d = await get<NameResponse>(`/api/name/${encodeURIComponent(english)}?limit=12`);
  const topics = (d.completion_objects ?? []).filter(o => o.type === 'PersonTopic' && typeof o.key === 'string').slice(0, 4);
  const out: { he: string; en: string; slug: string }[] = [];
  for (const t of topics) {
    try {
      const topic = await getTopic(t.key as string);
      const name = ownName(topic.he);
      if (name && !out.some(o => o.he === name)) out.push({ he: name, en: topic.en, slug: topic.slug });
    } catch { /* skip a topic that will not load */ }
  }
  return out;
}

interface RawTopic {
  slug: string;
  primaryTitle?: { en?: string; he?: string };
  titles?: { text: string; lang: string; primary?: boolean }[];
  description?: { en?: string; he?: string };
  subclass?: string;
  numSources?: number;
  links?: Record<string, { links?: { topic: string; title?: { en?: string; he?: string } }[] }>;
  refs?: { about?: { refs?: RawTopicRef[] } };
}
interface RawTopicRef {
  ref: string;
  is_sheet?: boolean;
  order?: { curatedPrimacy?: { en?: number }; pr?: number };
  descriptions?: { en?: { title?: string; prompt?: string; published?: boolean } };
}

export interface TopicLink { slug: string; en: string; he: string }
export interface Topic {
  slug: string;
  en: string;
  he: string;
  heTitles: string[];        // every Hebrew spelling Sefaria lists
  description: string;
  isPerson: boolean;
  gender: 'm' | 'f' | null;
  numSources: number;
  parents: TopicLink[];
  children: TopicLink[];
  spouses: TopicLink[];
  siblings: TopicLink[];
}

function linkList(raw: RawTopic, type: string): TopicLink[] {
  // Link records carry a slug only; the name is read from the slug until the person is looked up.
  return (raw.links?.[type]?.links ?? []).map(l => ({ slug: l.topic, en: l.title?.en ?? prettySlug(l.topic), he: l.title?.he ?? '' }));
}

export function parseTopic(raw: RawTopic): Topic {
  const gender = raw.links?.['has-gender']?.links?.[0]?.topic;
  return {
    slug: raw.slug,
    en: raw.primaryTitle?.en ?? raw.slug,
    he: raw.primaryTitle?.he ?? '',
    heTitles: (raw.titles ?? []).filter(t => t.lang === 'he').map(t => t.text),
    description: (raw.description?.en ?? '').trim(),
    isPerson: raw.subclass === 'person',
    gender: gender === 'male' ? 'm' : gender === 'female' ? 'f' : null,
    numSources: raw.numSources ?? 0,
    parents: linkList(raw, 'child-of'),
    children: linkList(raw, 'parent-of'),
    spouses: linkList(raw, 'spouse-of'),
    siblings: linkList(raw, 'sibling-of'),
  };
}

export async function getTopic(slug: string): Promise<Topic> {
  const raw = await get<RawTopic>(`/api/v2/topics/${encodeURIComponent(slug)}?with_links=1&with_refs=0`);
  return parseTopic(raw);
}

export interface FeaturedSource { ref: string; title: string; blurb: string }

/** Sources Sefaria's editors titled for this topic. A large download, so only on request. */
export async function getFeaturedSources(slug: string, limit = 8): Promise<FeaturedSource[]> {
  const raw = await get<RawTopic>(`/api/v2/topics/${encodeURIComponent(slug)}?with_links=0&with_refs=1`, false);
  const refs = (raw.refs?.about?.refs ?? []).filter(r => !r.is_sheet && r.descriptions?.en?.title && r.descriptions.en.published !== false);
  const seen = new Set<string>();
  return refs
    .sort((a, b) => (b.order?.curatedPrimacy?.en ?? 0) - (a.order?.curatedPrimacy?.en ?? 0) || (b.order?.pr ?? 0) - (a.order?.pr ?? 0))
    .filter(r => (seen.has(r.ref) ? false : (seen.add(r.ref), true)))
    .slice(0, limit)
    .map(r => ({ ref: r.ref, title: r.descriptions!.en!.title!, blurb: (r.descriptions!.en!.prompt ?? '').trim() }));
}

// ───────────────────────────── search ─────────────────────────────

export interface SearchHit { ref: string; heRef: string; path: string }
export interface SearchResult {
  hits: SearchHit[];     // passages, best first; several editions of one passage count once
  total: number;         // matches Sefaria holds, editions counted separately
  complete: boolean;     // true only when every match came back, so the passages are all there are
}

interface RawSearch {
  hits?: { total?: number | { value: number }; hits?: { _source?: { ref?: string; heRef?: string; path?: string } }[] };
}

/**
 * Exact-spelling search inside one part of the library, best passages first.
 * Results are passages (several editions of one passage count once).
 */
export async function search(query: string, pathFilter: string, size = 30): Promise<SearchResult> {
  const body = {
    query, type: 'text', field: 'exact', slop: 0, start: 0, size,
    filters: [pathFilter], filter_fields: ['path'], aggs: [],
    source_proj: true, sort_method: 'score', sort_fields: ['pagesheetrank'],
    sort_reverse: false, sort_score_missing: 0.04,
  };
  const key = `sef:search:${pathFilter}:${query}:${size}`;
  const raw = await request<RawSearch>(key, `${SEFARIA}/api/search-wrapper`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const seen = new Set<string>();
  const hits: SearchHit[] = [];
  for (const h of raw.hits?.hits ?? []) {
    const s = h._source;
    if (!s?.ref || seen.has(s.ref)) continue;
    seen.add(s.ref);
    hits.push({ ref: s.ref, heRef: s.heRef ?? '', path: s.path ?? '' });
  }
  const t = raw.hits?.total;
  const received = raw.hits?.hits?.length ?? 0;
  const total = typeof t === 'number' ? t : t?.value ?? received;
  // Editions are folded into passages after the answer arrives, so a short list of passages
  // does not mean the search was exhausted: only receiving every match does.
  return { hits, total, complete: received >= total };
}

/**
 * The line above a shelf of passages. A list that was cut off is never called
 * complete: its passages are "the ones Sefaria ranks first", however few they are.
 */
export function describeHits(passages: number, shown: number, complete: boolean): string {
  if (complete && passages <= shown) return `${passages} ${passages === 1 ? 'passage' : 'passages'} found. `;
  return shown === 1 ? 'The passage Sefaria ranks first. ' : `The ${shown} passages Sefaria ranks first. `;
}

export const searchLink = (query: string, pathFilter: string): string =>
  `${SEFARIA}/search?q=${encodeURIComponent(query)}&tab=text&tpathFilters=${encodeURIComponent(pathFilter)}&tvar=0&tsort=relevance`;

// ───────────────────────────── texts ─────────────────────────────

export interface Edition {
  text: string[];          // one entry per segment
  versionTitle: string;
  license: string;
  source: string;
  shown: boolean;          // false -> licence allows a link only
}
export interface SourceText {
  ref: string;
  heRef: string;
  he: Edition | null;
  en: Edition | null;
  link: string;
}

interface RawVersion { text: unknown; versionTitle?: string; license?: string; versionSource?: string; actualLanguage?: string; language?: string; languageFamilyName?: string }
interface RawText { ref: string; heRef?: string; versions?: RawVersion[] }

function flatten(t: unknown): string[] {
  if (Array.isArray(t)) return t.flatMap(flatten);
  if (typeof t === 'string') { const s = t.trim(); return s ? [s] : []; }
  return [];
}

function edition(v: RawVersion | undefined): Edition | null {
  if (!v) return null;
  const text = flatten(v.text);
  if (text.length === 0) return null;
  const license = v.license ?? '';
  const shown = mayDisplay(license, { commercial: COMMERCIAL });
  return { text: shown ? text : [], versionTitle: v.versionTitle ?? '', license, source: v.versionSource ?? '', shown };
}

const isHebrew = (v: RawVersion) => (v.actualLanguage ?? v.language) === 'he' || v.languageFamilyName === 'hebrew';

/**
 * A passage in Hebrew and in English, each with its edition and licence.
 * Pass preferEnglish to ask for a named English edition first.
 */
export async function getText(ref: string, preferEnglish?: string): Promise<SourceText> {
  const en = preferEnglish ? `english|${preferEnglish}` : 'english';
  const path = `/api/v3/texts/${encodeURIComponent(refToUrl(ref))}?version=hebrew&version=${encodeURIComponent(en)}&return_format=text_only`;
  const raw = await get<RawText>(path);
  const versions = raw.versions ?? [];
  return {
    ref: raw.ref ?? ref,
    heRef: raw.heRef ?? '',
    he: edition(versions.find(isHebrew)),
    en: edition(versions.find(v => !isHebrew(v))),
    link: refLink(raw.ref ?? ref),
  };
}
