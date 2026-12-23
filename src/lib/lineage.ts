// Lines of descent among biblical figures, from the parent/child links Sefaria
// records. A snapshot ships with the app; anyone missing is added live.

export interface Person { en: string; he: string; g?: 'm' | 'f'; p: string[]; full: boolean }
export interface LineageData { built: string; source: string; note: string; nodes: Record<string, Person> }

export interface Generation { slug: string; en: string; he: string; with?: { slug: string; en: string; he: string } }

export type Relation =
  | { kind: 'same' }
  | { kind: 'descends'; of: 'first' | 'second'; generations: number; path: string[] }   // path runs from descendant up to ancestor
  | { kind: 'shared'; ancestor: string; firstPath: string[]; secondPath: string[] }
  | { kind: 'none' };

/** "menasseh-(king-of-judah)" -> "Menasseh (King of Judah)": a readable name from a Sefaria slug. */
export function prettySlug(slug: string): string {
  return slug.replace(/\d+$/, '').split('-')
    .map(w => (/^(of|the|ben|bat)$/.test(w) ? w : w.replace(/^(\(?)([a-z])/, (_m, p: string, c: string) => p + c.toUpperCase())))
    .join(' ');
}

export class Lineage {
  readonly nodes: Record<string, Person>;
  readonly built: string;
  private depthCache = new Map<string, number>();

  constructor(data: LineageData) {
    this.nodes = { ...data.nodes };
    this.built = data.built;
  }

  has(slug: string): boolean { return slug in this.nodes; }
  get(slug: string): Person | undefined { return this.nodes[slug]; }

  /** Add or complete a person learned from a live Sefaria call. */
  add(slug: string, person: { en: string; he: string; g?: 'm' | 'f' | null; parents: { slug: string; en: string; he: string }[] }): void {
    for (const p of person.parents) {
      if (!this.nodes[p.slug]) this.nodes[p.slug] = { en: p.en || prettySlug(p.slug), he: p.he, p: [], full: false };
    }
    const prior = this.nodes[slug]?.p ?? [];
    this.nodes[slug] = {
      en: person.en, he: person.he,
      ...(person.g ? { g: person.g } : {}),
      p: [...new Set([...person.parents.map(p => p.slug), ...prior])],
      full: true,
    };
    this.depthCache.clear();
  }

  /** People whose parents are not yet known for certain: fetch these to extend a line. */
  needsFetch(slug: string): boolean {
    const n = this.nodes[slug];
    return !n || !n.full;
  }

  /** How many recorded generations stand above this person. */
  depth(slug: string, guard = new Set<string>()): number {
    const hit = this.depthCache.get(slug);
    if (hit !== undefined) return hit;
    if (guard.has(slug)) return 0;
    guard.add(slug);
    const parents = this.nodes[slug]?.p ?? [];
    const d = parents.length ? 1 + Math.max(...parents.map(p => this.depth(p, guard))) : 0;
    guard.delete(slug);
    this.depthCache.set(slug, d);
    return d;
  }

  /**
   * The parent a line is traced through: the father where Sefaria records one.
   * Sefaria leaves the gender of some people unrecorded, so failing a known
   * father the line takes a parent who is not known to be the mother, and only
   * then whichever parent has the longer recorded ancestry.
   */
  mainParent(slug: string): string | undefined {
    const parents = this.nodes[slug]?.p ?? [];
    if (parents.length === 0) return undefined;
    const fathers = parents.filter(p => this.nodes[p]?.g === 'm');
    const notMothers = parents.filter(p => this.nodes[p]?.g !== 'f');
    const pool = fathers.length ? fathers : notMothers.length ? notMothers : parents;
    return [...pool].sort((a, b) => this.depth(b) - this.depth(a))[0];
  }

  /** The line upward from a person, nearest generation first. The person is not included. */
  ancestors(slug: string): Generation[] {
    const out: Generation[] = [];
    const seen = new Set<string>([slug]);
    let cur = slug;
    for (;;) {
      const main = this.mainParent(cur);
      if (!main || seen.has(main)) break;
      seen.add(main);
      const node = this.nodes[main];
      const other = (this.nodes[cur]?.p ?? []).find(p => p !== main);
      const o = other ? this.nodes[other] : undefined;
      out.push({ slug: main, en: node.en, he: node.he, ...(other && o ? { with: { slug: other, en: o.en, he: o.he } } : {}) });
      cur = main;
    }
    return out;
  }

  /** The top of a line that still needs a live lookup, or null when the line is complete. */
  openEnd(slug: string): string | null {
    let cur = slug;
    const seen = new Set<string>();
    for (;;) {
      if (seen.has(cur)) return null;
      seen.add(cur);
      if (this.needsFetch(cur)) return cur;
      // Both parents are looked up before one is chosen, so the choice is made knowing who is who.
      const unknown = (this.nodes[cur]?.p ?? []).find(p => this.needsFetch(p));
      if (unknown) return unknown;
      const main = this.mainParent(cur);
      if (!main) return null;
      cur = main;
    }
  }

  /** Shortest path upward from one person to another, through any parent. */
  private pathUp(from: string, to: string): string[] | null {
    const prev = new Map<string, string | null>([[from, null]]);
    let frontier = [from];
    while (frontier.length) {
      const next: string[] = [];
      for (const s of frontier) {
        if (s === to) {
          const path: string[] = [];
          for (let c: string | null = s; c; c = prev.get(c) ?? null) path.unshift(c);
          return path;
        }
        for (const p of this.nodes[s]?.p ?? []) {
          if (!prev.has(p)) { prev.set(p, s); next.push(p); }
        }
      }
      frontier = next;
    }
    return null;
  }

  private allAncestors(slug: string): Map<string, number> {
    const dist = new Map<string, number>([[slug, 0]]);
    let frontier = [slug];
    while (frontier.length) {
      const next: string[] = [];
      for (const s of frontier) {
        for (const p of this.nodes[s]?.p ?? []) {
          if (!dist.has(p)) { dist.set(p, dist.get(s)! + 1); next.push(p); }
        }
      }
      frontier = next;
    }
    return dist;
  }

  /** How two people stand to each other in the recorded lines. */
  relation(first: string, second: string): Relation {
    if (first === second) return { kind: 'same' };
    if (!this.has(first) || !this.has(second)) return { kind: 'none' };
    const up = this.pathUp(first, second);
    if (up) return { kind: 'descends', of: 'second', generations: up.length - 1, path: up };
    const down = this.pathUp(second, first);
    if (down) return { kind: 'descends', of: 'first', generations: down.length - 1, path: down };
    const a = this.allAncestors(first), b = this.allAncestors(second);
    let best: string | null = null, bestSum = Infinity;
    for (const [slug, da] of a) {
      const db = b.get(slug);
      if (db !== undefined && da + db < bestSum) { best = slug; bestSum = da + db; }
    }
    if (!best) return { kind: 'none' };
    return { kind: 'shared', ancestor: best, firstPath: this.pathUp(first, best)!, secondPath: this.pathUp(second, best)! };
  }

  name(slug: string): { en: string; he: string } {
    const n = this.nodes[slug];
    return { en: n?.en || prettySlug(slug), he: n?.he ?? '' };
  }
}
