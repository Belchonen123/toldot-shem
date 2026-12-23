// Acceptance check 4: lines of descent from the Sefaria snapshot.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Lineage, prettySlug, type LineageData } from '../src/lib/lineage';

const data = JSON.parse(readFileSync('public/data/lineage.json', 'utf8')) as LineageData;
const fresh = () => new Lineage(data);

describe('lineage snapshot', () => {
  it('names every person', () => {
    for (const [slug, n] of Object.entries(data.nodes)) {
      expect(n.en, slug).toBeTruthy();
      expect(n.en, slug).toBe(n.en.trim());
    }
  });

  it('only points at people it holds', () => {
    for (const n of Object.values(data.nodes)) for (const p of n.p) expect(data.nodes[p], p).toBeDefined();
  });

  it('has no person who is their own ancestor', () => {
    const l = fresh();
    for (const slug of Object.keys(data.nodes)) expect(l.ancestors(slug).map(g => g.slug)).not.toContain(slug);
  });
});

describe('lines of descent', () => {
  const l = fresh();

  it('traces Hezekiah back through David and Judah to Abraham', () => {
    const line = l.ancestors('hezekiah').map(g => g.slug);
    expect(line[0]).toBe('ahaz');
    for (const s of ['king-david', 'jesse', 'boaz', 'judah', 'jacob', 'isaac', 'abraham', 'terach']) expect(line).toContain(s);
    expect(line.indexOf('king-david')).toBeLessThan(line.indexOf('judah'));
    expect(line.indexOf('judah')).toBeLessThan(line.indexOf('abraham'));
  });

  it('names the other parent beside the one the line runs through', () => {
    const isaac = l.ancestors('jacob')[0];
    expect(isaac.slug).toBe('isaac');
    expect(isaac.with?.slug).toBe('rebecca');
  });

  it('runs through the father even where Sefaria records no gender for him', () => {
    // Joseph has no gender link on Sefaria; his wife Osnat is recorded as female.
    expect(data.nodes['joseph'].g).toBeUndefined();
    const line = l.ancestors('ephraim').map(g => g.slug);
    expect(line.slice(0, 3)).toEqual(['joseph', 'jacob', 'isaac']);
  });

  it('says how two people stand to each other', () => {
    const r = l.relation('hezekiah', 'abraham');
    expect(r.kind).toBe('descends');
    if (r.kind === 'descends') {
      expect(r.of).toBe('second');
      expect(r.generations).toBe(26);
      expect(r.path[0]).toBe('hezekiah');
      expect(r.path[r.path.length - 1]).toBe('abraham');
    }
    const back = l.relation('abraham', 'hezekiah');
    expect(back.kind === 'descends' && back.of).toBe('first');
  });

  it('finds a shared ancestor for cousins', () => {
    const r = l.relation('rachel', 'isaac');
    expect(r.kind).toBe('shared');
    if (r.kind === 'shared') expect(r.ancestor).toBe('terach');
  });

  it('handles the same person and strangers', () => {
    expect(l.relation('abraham', 'abraham').kind).toBe('same');
    expect(l.relation('abraham', 'nobody-at-all').kind).toBe('none');
  });
});

describe('growing a line from live lookups', () => {
  it('reports the open end, then closes it', () => {
    const l = new Lineage({ built: 'x', source: 'x', note: 'x', nodes: {} });
    l.add('child', { en: 'Child', he: '', g: 'm', parents: [{ slug: 'father', en: '', he: '' }] });
    expect(l.name('father').en).toBe('Father');
    expect(l.openEnd('child')).toBe('father');
    l.add('father', { en: 'Father', he: 'אב', g: 'm', parents: [] });
    expect(l.openEnd('child')).toBeNull();
    expect(l.ancestors('child').map(g => g.en)).toEqual(['Father']);
  });

  it('looks both parents up before choosing which one the line runs through', () => {
    const l = new Lineage({ built: 'x', source: 'x', note: 'x', nodes: {} });
    l.add('child', { en: 'Child', he: '', parents: [{ slug: 'mother', en: '', he: '' }, { slug: 'father', en: '', he: '' }] });
    expect(l.openEnd('child')).toBe('mother');
    l.add('mother', { en: 'Mother', he: '', g: 'f', parents: [{ slug: 'her-father', en: '', he: '' }] });
    expect(l.openEnd('child')).toBe('father');        // not her-father: the other parent comes first
    l.add('father', { en: 'Father', he: '', parents: [] });   // no gender recorded, no parents
    expect(l.mainParent('child')).toBe('father');     // the mother has the longer record, and is still not the line
    expect(l.ancestors('child').map(g => g.slug)).toEqual(['father']);
  });

  it('survives a loop in the data', () => {
    const l = new Lineage({ built: 'x', source: 'x', note: 'x', nodes: {} });
    l.add('a', { en: 'A', he: '', parents: [{ slug: 'b', en: 'B', he: '' }] });
    l.add('b', { en: 'B', he: '', parents: [{ slug: 'a', en: 'A', he: '' }] });
    expect(l.ancestors('a').length).toBeLessThan(3);
    expect(l.openEnd('a')).toBeNull();
    expect(l.depth('a')).toBeLessThan(5);
  });

  it('reads a name out of a slug', () => {
    expect(prettySlug('menasseh-(king-of-judah)')).toBe('Menasseh (King of Judah)');
    expect(prettySlug('elimelekh1')).toBe('Elimelekh');
    expect(prettySlug('nachshon-ben-aminadav')).toBe('Nachshon ben Aminadav');
  });
});
