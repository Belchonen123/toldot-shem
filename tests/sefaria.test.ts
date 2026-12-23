// Acceptance check 5: the Sefaria client is polite and honest. One request at
// a time, cached, retried when the server is busy, and never shows an edition
// whose licence is unknown.
import { beforeEach, describe, expect, it } from 'vitest';
import { callCount, describeHits, getText, leavePage, lookupName, onThrottle, ownName, search, SefariaError, setFetcher, setPacing, suggestHebrew, titleNames } from '../src/lib/sefaria';

type Reply = { status?: number; body: unknown };
function fake(replies: (url: string, init?: RequestInit) => Reply) {
  const log: { url: string; at: number }[] = [];
  let inFlight = 0, maxInFlight = 0;
  setFetcher(async (url, init) => {
    log.push({ url, at: Date.now() });
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise(r => setTimeout(r, 15));
    inFlight--;
    const r = replies(url, init);
    const text = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return new Response(text, { status: r.status ?? 200 });
  });
  return { log, max: () => maxInFlight };
}

const TEXT = {
  ref: 'Zohar, Introduction 6:26', heRef: 'ספר הזהר, הקדמה ו׳:כ״ו',
  versions: [
    { text: 'עָאלַת אָת צ', versionTitle: 'Vocalized Zohar, Israel 2013', license: 'unknown', actualLanguage: 'he' },
    { text: 'Enters the Zade and says', versionTitle: 'The Zohar; London, Soncino Press, 1933', license: 'Public Domain', actualLanguage: 'en' },
  ],
};

describe('texts and licences', () => {
  beforeEach(() => { fake(() => ({ body: TEXT })); });

  it('shows the public-domain English and withholds the unlicensed Aramaic', async () => {
    const t = await getText('Zohar, Introduction 6:26');
    expect(t.en?.shown).toBe(true);
    expect(t.en?.text).toEqual(['Enters the Zade and says']);
    expect(t.he?.shown).toBe(false);
    expect(t.he?.text).toEqual([]);
    expect(t.he?.versionTitle).toBe('Vocalized Zohar, Israel 2013');
    expect(t.link).toBe('https://www.sefaria.org/Zohar,_Introduction_6.26');
  });

  it('asks once for the same passage', async () => {
    const before = callCount();
    await getText('Zohar, Introduction 6:26');
    await getText('Zohar, Introduction 6:26');
    expect(callCount() - before).toBe(1);
  });
});

describe('the queue', () => {
  it('sends one request at a time, spaced apart', async () => {
    const net = fake(() => ({ body: TEXT }));
    await Promise.all(['Genesis 1:1', 'Genesis 1:2', 'Genesis 1:3', 'Genesis 1:4'].map(r => getText(r)));
    expect(net.max()).toBe(1);
    expect(net.log).toHaveLength(4);
    for (let i = 1; i < net.log.length; i++) expect(net.log[i].at - net.log[i - 1].at).toBeGreaterThanOrEqual(280);
  });

  it('tries again when the server is busy', async () => {
    let n = 0;
    fake(() => (++n < 2 ? { status: 504, body: '<html>unavailable</html>' } : { body: TEXT }));
    const t = await getText('Exodus 1:1');
    expect(n).toBe(2);
    expect(t.en?.shown).toBe(true);
  }, 10_000);

  it('rests when Sefaria says too many requests, tells the page, then slows down', async () => {
    setPacing({ limitWait: 120, slowGap: 150 });
    let n = 0;
    const net = fake(() => (++n === 1 ? { status: 429, body: 'slow down' } : { body: TEXT }));
    const pauses: number[] = [];
    const off = onThrottle(ms => pauses.push(ms));
    await getText('Leviticus 1:1');
    await getText('Leviticus 1:2');
    off();
    expect(pauses).toEqual([120]);
    expect(net.log).toHaveLength(3);
    expect(net.log[1].at - net.log[0].at).toBeGreaterThanOrEqual(120);
    expect(net.log[2].at - net.log[1].at).toBeGreaterThanOrEqual(140);
    setPacing({ limitWait: 5000, slowGap: 900 });
  }, 10_000);

  it('drops what is still waiting when the reader leaves the page', async () => {
    const net = fake(() => ({ body: TEXT }));
    const first = getText('Numbers 1:1');
    const waiting = [getText('Numbers 1:2'), getText('Numbers 1:3')];
    waiting.forEach(p => p.catch(() => undefined));
    await new Promise(r => setTimeout(r, 5));   // the first request is on its way
    leavePage();
    await expect(first).resolves.toBeTruthy();
    for (const p of waiting) await expect(p).rejects.toBeInstanceOf(SefariaError);
    expect(net.log).toHaveLength(1);
    expect((await getText('Numbers 1:4')).ref).toBe(TEXT.ref);   // the new page's requests go through
  });

  it('does not retry an answer that will not change', async () => {
    let n = 0;
    fake(() => { n++; return { status: 403, body: 'forbidden' }; });
    await expect(getText('Joshua 1:1')).rejects.toMatchObject({ status: 403 });
    expect(n).toBe(1);
  });

  it('when the network is down, fails the waiting requests at once instead of one slow failure each', async () => {
    setPacing({ busyWait: 20, downFor: 400 });
    let n = 0;
    setFetcher(async () => { n++; throw new TypeError('Failed to fetch'); });
    const started = Date.now();
    const results = await Promise.allSettled(['Judges 1:1', 'Judges 1:2', 'Judges 1:3', 'Judges 1:4'].map(r => getText(r)));
    expect(results.every(r => r.status === 'rejected')).toBe(true);
    expect(n).toBe(4);                               // the first request's four tries, nothing more
    expect(Date.now() - started).toBeLessThan(2500);
    await new Promise(r => setTimeout(r, 450));      // after the pause, requests are tried again
    fake(() => ({ body: TEXT }));
    expect((await getText('Judges 1:5')).ref).toBe(TEXT.ref);
    setPacing({ busyWait: 900, downFor: 8000 });
  }, 10_000);

  it('passes a time limit to every request', async () => {
    let seen: RequestInit | undefined;
    setFetcher(async (_url, init) => { seen = init; return new Response(JSON.stringify(TEXT)); });
    await getText('Ruth 1:1');
    expect(seen?.signal).toBeInstanceOf(AbortSignal);
  });

  it('does not retry a reference that does not exist', async () => {
    let n = 0;
    fake(() => { n++; return { body: { error: 'Zohar, Introduction 6 starts at 22' } }; });
    await expect(getText('Zohar, Introduction 6:2')).rejects.toBeInstanceOf(SefariaError);
    expect(n).toBe(1);
  });

  it('keeps working after a failure', async () => {
    let n = 0;
    fake(() => (++n === 1 ? { status: 404, body: 'gone' } : { body: TEXT }));
    await expect(getText('Nowhere 1:1')).rejects.toBeInstanceOf(SefariaError);
    expect((await getText('Exodus 2:1')).ref).toBe(TEXT.ref);
  });
});

describe('names and search', () => {
  it('keeps exact-title people and topics, people first, and drops authors', async () => {
    fake(() => ({ body: { is_ref: false, completion_objects: [
      { title: 'ציון לנפש חיה', type: 'ref', key: 'Tziyyun LeNefesh Chayyah' },
      { title: 'ציון', type: 'Topic', key: 'zion' },
      { title: 'ציון', type: 'PersonTopic', key: 'someone' },
      { title: 'ציון', type: 'AuthorTopic', key: 'an-author' },
      { title: 'ציונות', type: 'Topic', key: 'zionism' },
    ] } }));
    expect(await lookupName('ציון')).toEqual([
      { slug: 'someone', title: 'ציון', type: 'PersonTopic' },
      { slug: 'zion', title: 'ציון', type: 'Topic' },
    ]);
  });

  it('sees through a parent’s name or a title in Sefaria’s spelling', () => {
    expect(titleNames('לבן בן בתואל', 'לבן', true)).toBe(true);
    expect(titleNames('המלך מנשה', 'מנשה', true)).toBe(true);
    expect(titleNames('אַבְרָהָם', 'אברהם', true)).toBe(true);
    expect(titleNames('רחל בת לבן', 'לבן', true)).toBe(false);   // Lavan is only her father here
    expect(titleNames('אברהם ושרה', 'אברהם', true)).toBe(false);
    expect(titleNames('ציונות', 'ציון', false)).toBe(false);
    expect(titleNames('לבן בן בתואל', 'לבן', false)).toBe(false); // only people get the allowance
  });

  it('takes the name alone out of a Sefaria title', () => {
    expect(ownName('דָּוִד הַמֶּלֶךְ')).toBe('דוד');
    expect(ownName('לבן בן בתואל')).toBe('לבן');
    expect(ownName('המלך מנשה')).toBe('מנשה');
    expect(ownName('בן ציון')).toBe('בן ציון');     // a name that begins with בן keeps it
    expect(ownName('רחל')).toBe('רחל');
  });

  it('suggests the name alone for a name typed in English', async () => {
    fake(url => url.includes('/api/name/')
      ? { body: { is_ref: false, completion_objects: [{ title: 'David', type: 'PersonTopic', key: 'king-david' }, { title: 'David Kimhi', type: 'AuthorTopic', key: 'radak' }] } }
      : { body: { slug: 'king-david', primaryTitle: { en: 'King David', he: 'דוד המלך' }, subclass: 'person' } });
    expect(await suggestHebrew('David')).toEqual([{ he: 'דוד', en: 'King David', slug: 'king-david' }]);
  });

  it('counts a passage once however many editions match', async () => {
    const hit = (ref: string, version: string) => ({ _source: { ref, heRef: 'x', path: 'Kabbalah/Zohar/Zohar', version } });
    const net = fake(() => ({ body: { hits: { total: 55, hits: [hit('Zohar, Introduction 10:58', 'A'), hit('Zohar, Introduction 19:180', 'B'), hit('Zohar, Introduction 19:180', 'C')] } } }));
    const res = await search('חזקיהו', 'Kabbalah/Zohar/Zohar');
    expect(res.hits.map(h => h.ref)).toEqual(['Zohar, Introduction 10:58', 'Zohar, Introduction 19:180']);
    expect(net.log[0].url).toBe('https://www.sefaria.org/api/search-wrapper');
    // Sefaria holds 55 matches and sent 3, so this is not the whole list.
    expect(res.complete).toBe(false);
  });

  it('knows a whole list from the first page of a longer one', async () => {
    const hit = (ref: string) => ({ _source: { ref, heRef: 'x', path: 'Mishnah' } });
    fake(() => ({ body: { hits: { total: 3, hits: [hit('Mishnah Eduyot 8:7'), hit('Mishnah Eduyot 8:7'), hit('Mishnah Avot 1:1')] } } }));
    const whole = await search('א', 'Mishnah');
    expect(whole.hits).toHaveLength(2);
    expect(whole.complete).toBe(true);                    // all 3 matches came; they are 2 passages
    // Thirty matches came back, all editions of four passages, and Sefaria has 400 more.
    fake(() => ({ body: { hits: { total: { value: 430 }, hits: Array.from({ length: 30 }, (_, i) => hit(`Zohar, Bereshit ${i % 4}:1`)) } } }));
    const first = await search('ב', 'Kabbalah/Zohar/Zohar');
    expect(first.hits).toHaveLength(4);
    expect(first.complete).toBe(false);
  });

  it('never calls a cut-off list complete, and always leaves a way to the rest', () => {
    // Four passages on the page, but the list was cut off: they are the first, not all.
    expect(describeHits(4, 4, false)).toBe('The 4 passages Sefaria ranks first. ');
    expect(describeHits(12, 5, false)).toBe('The 5 passages Sefaria ranks first. ');
    expect(describeHits(12, 5, true)).toBe('The 5 passages Sefaria ranks first. ');
    expect(describeHits(4, 4, true)).toBe('4 passages found. ');
    expect(describeHits(1, 1, true)).toBe('1 passage found. ');
    expect(describeHits(1, 1, false)).toBe('The passage Sefaria ranks first. ');
  });
});
