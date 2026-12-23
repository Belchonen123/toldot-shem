// What a screen reader is given.
//
// No screen reader runs here. These checks read the same thing one reads: the
// accessibility tree, the names and roles the browser computes for every part
// of the page. They hold in place what was found by reading that tree from top
// to bottom, the way a blind reader would meet the page.
import type { Page } from '@playwright/test';
import { expect, settled, STUDY, test } from './fixtures';

/** Every link and button on the page with the name a screen reader would speak. */
async function named(page: Page): Promise<{ role: string; name: string; href: string; lang: string }[]> {
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a[href], button, summary')].filter(e => e.getClientRects().length > 0).map(e => ({
    role: e.tagName === 'A' ? 'link' : e.tagName === 'SUMMARY' ? 'summary' : 'button',
    name: (e.hasAttribute('aria-labelledby')
      ? (e.getAttribute('aria-labelledby') ?? '').split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' ')
      : e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim(),
    href: e.getAttribute('href') ?? '',
    lang: e.closest('[lang]')?.getAttribute('lang') ?? '',
  })));
}

test.describe('first page, as a screen reader meets it', () => {
  test('one banner, one main, one heading, and every field has a name', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Study this name' })).toBeVisible();
    await expect(page.locator('body')).toMatchAriaSnapshot(`
      - banner
      - main:
        - heading "Study a Hebrew name" [level=1]
        - textbox "Hebrew name"
        - paragraph:
          - button "Open the letter board"
        - combobox "Son of or daughter of"
        - textbox /A parent’s Hebrew name/
        - textbox /The name in English letters/
        - group /Date of birth/:
          - textbox "Date of birth"
          - checkbox "Born after sunset"
          - combobox "Torah readings as read"
        - button "Study this name"
    `);
    expect(await page.locator('html').getAttribute('lang')).toBe('en');
  });

  test('the letter board names each key in English, with final forms told apart', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Open the letter board' }).click();
    await expect(page.getByRole('button', { name: 'Close the letter board' })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: 'Letter Nun נ', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Letter final Nun ן', exact: true })).toBeVisible();
    const keys = await page.locator('.board-keys button').evaluateAll(list => list.map(b => ({ label: b.getAttribute('aria-label') ?? '', lang: b.getAttribute('lang'), inner: b.querySelector('span')?.getAttribute('lang') })));
    expect(keys).toHaveLength(27);
    expect(new Set(keys.map(k => k.label)).size).toBe(27);          // no two keys are spoken alike
    for (const k of keys) { expect(k.lang).toBe('en'); expect(k.inner).toBe('he'); }
  });

  test('a mistake is announced and tied to its field', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('Rachel');
    await page.getByRole('button', { name: 'Study this name' }).click();
    const field = page.getByLabel('Hebrew name', { exact: true });
    await expect(field).toBeFocused();
    const describedBy = (await field.getAttribute('aria-describedby') ?? '').split(' ');
    expect(describedBy).toContain('given-error');
    await expect(page.locator('#given-error')).not.toBeEmpty();
    expect(await page.locator('#given-error').getAttribute('role')).toBe('alert');
  });
});

test.describe('a study, as a screen reader meets it', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./' + STUDY);
    await settled(page);
  });

  test('landmarks: a banner, a navigation list, and one main that holds the name and the report', async ({ page, isMobile }) => {
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    // The list of sections stands beside the report on a wide screen. A phone has no room for it
    // and does not show it to anyone; there a reader moves by headings, which the next check holds.
    await expect(page.getByRole('navigation', { name: 'Sections of this study' })).toHaveCount(isMobile ? 0 : 1);
    await expect(page.getByRole('contentinfo')).toHaveCount(0);   // the colophon sits inside main, so it is no page footer
    // The name is the page's one top heading, and it is inside main.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'רחל בת לבן' })).toHaveCount(1);
    // Nothing a reader needs lies outside a landmark.
    const stray = await page.evaluate(() => [...document.querySelectorAll('h1, h2, h3, p, button, a[href], details')]
      .filter(e => e.getClientRects().length > 0 && !e.closest('main, header, nav, [role="status"]') && !e.classList.contains('skip')).map(e => e.outerHTML.slice(0, 80)));
    expect(stray).toEqual([]);
  });

  test('headings step down one level at a time, and each part of the study has one', async ({ page }) => {
    const levels = await page.locator('h1, h2, h3, h4, h5, h6').evaluateAll(list => list.filter(h => h.getClientRects().length > 0).map(h => ({ level: Number(h.tagName[1]), text: (h.getAttribute('aria-label') ?? h.textContent ?? '').trim() })));
    expect(levels[0].level).toBe(1);
    for (let i = 1; i < levels.length; i++) expect(levels[i].level - levels[i - 1].level, `after "${levels[i - 1].text}" comes "${levels[i].text}"`).toBeLessThanOrEqual(1);
    const h2 = levels.filter(h => h.level === 2).map(h => h.text);
    for (const part of ['רחל', 'לבן', 'Where the names meet', 'A verse for the name', 'The day of birth', 'How the name was checked']) expect(h2).toContain(part);
    for (const h of levels) expect(h.text).not.toBe('');
  });

  test('the whole page reads in this order', async ({ page, isMobile }) => {
    const sections = isMobile ? '' : `
        - navigation "Sections of this study":
          - list:
            - listitem:
              - link "The letters"
            - listitem:
              - link "The whole name"`;
    // A phone's browser has its own share and print, so the bar there keeps only the one button it needs.
    const tools = isMobile ? '' : `
        - button "Copy link"
        - button "Print or save as PDF"`;
    await expect(page.locator('body')).toMatchAriaSnapshot(`
      - link "Skip the letters and go to the report"
      - banner:
        - link /Toldot Shem/${tools}
        - button "Study another name"
      - main:
        - heading "רחל בת לבן" [level=1]:
          - 'button "Resh: what the Zohar says of this letter" [pressed]'
          - 'button "Chet: what the Zohar says of this letter"'
          - 'button "Lamed: what the Zohar says of this letter"'
        - heading /Resh/ [level=2]
        - term: What the letter says
        - term: What she is told${sections}
        - heading "Rachel bat Lavan" [level=2]
        - heading "רחל" [level=2]
        - heading "In Tanakh" [level=3]
        - heading "Who carried the name" [level=3]
        - heading "In the Zohar" [level=3]
        - heading "לבן" [level=2]
        - heading "Where the names meet" [level=2]
        - heading "A verse for the name" [level=2]
        - heading "The day of birth" [level=2]
        - heading "How the name was checked" [level=2]
    `);
  });

  test('no title carries a stray plus or minus, and no button or link is nameless', async ({ page }) => {
    const all = await named(page);
    expect(all.length).toBeGreaterThan(80);
    for (const x of all) {
      expect(x.name, `${x.role} with no name`).not.toBe('');
      expect(x.name, `${x.role} "${x.name}"`).not.toMatch(/(^|\s)[+\u2212−](\s|$)/);
    }
    // The mark that shows open and closed is drawn, so it has no text at all.
    const marks = await page.locator('.source summary').evaluateAll(list => list.map(s => getComputedStyle(s, '::after').content));
    expect(marks.length).toBeGreaterThan(20);
    for (const m of marks) expect(['""', "''", 'none', 'normal']).toContain(m);
  });

  test('links that go to different places never share a name', async ({ page }) => {
    // Open a list of verses too, so its many chapter-and-verse links are counted.
    const more = page.locator('[id="w-רחל"] details.more').first();
    await more.locator('summary').click();
    await expect(more.locator('.verse-index a').first()).toBeVisible();
    const links = (await named(page)).filter(x => x.role === 'link');
    const byName = new Map<string, Set<string>>();
    for (const l of links) { if (!byName.has(l.name)) byName.set(l.name, new Set()); byName.get(l.name)!.add(l.href); }
    const shared = [...byName.entries()].filter(([, hrefs]) => hrefs.size > 1).map(([name, hrefs]) => `${name} -> ${hrefs.size} places`);
    expect(shared).toEqual([]);
    // A verse link says its book as well as its numbers.
    await expect(more.locator('.verse-index a').first()).toHaveAttribute('aria-label', /^Genesis \d+:\d+$/);
    // The two shelves called "In the Zohar" each have a "see every match" link; each is named with its word.
    const zohar = links.filter(l => l.name.startsWith('See every match on Sefaria In the Zohar')).map(l => l.name);
    expect(zohar).toEqual(['See every match on Sefaria In the Zohar רחל', 'See every match on Sefaria In the Zohar לבן']);
    // And what is spoken always contains what is shown, for people who speak to their device.
    const mismatched = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a[aria-label]')]
      .filter(a => a.getClientRects().length > 0 && !(a.getAttribute('aria-label') ?? '').includes((a.textContent ?? '').trim())).map(a => `${a.textContent} / ${a.getAttribute('aria-label')}`));
    expect(mismatched).toEqual([]);
  });

  test('the chart offers only the books that have the word', async ({ page }) => {
    const chart = page.locator('[id="w-רחל"] .chart');
    const group = chart.getByRole('group', { name: /Verses with this word, book by book/ });
    await expect(group.getByRole('button')).toHaveCount(3);
    await expect(group.getByRole('button', { name: 'Genesis: 28 verses' })).toHaveCount(1);
    await expect(group.getByRole('button', { name: 'I Samuel: 1 verse' })).toHaveCount(1);
    await expect(group.getByRole('button', { name: 'Jeremiah: 1 verse' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /no verses/ })).toHaveCount(0);
    // The picture still shows all 39 books; the same numbers are there as a table.
    await expect(chart.locator('.col')).toHaveCount(39);
    await chart.locator('.table-view summary').click();
    await expect(chart.getByRole('row')).toHaveCount(4);   // a heading row and the three books
  });

  test('Hebrew is marked as Hebrew and English as English, so each is spoken in its own voice', async ({ page }) => {
    const wrong = await page.evaluate(() => {
      const out: string[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.nodeValue ?? '';
        if (!/[\u05D0-\u05EA]/.test(text)) continue;
        const lang = n.parentElement?.closest('[lang]')?.getAttribute('lang');
        if (lang !== 'he') out.push(`text not marked Hebrew: ${text.trim().slice(0, 40)}`);
      }
      for (const e of document.querySelectorAll<HTMLElement>('[aria-label]')) {
        const label = e.getAttribute('aria-label') ?? '';
        const lang = e.closest('[lang]')?.getAttribute('lang');
        const hebrew = /[\u05D0-\u05EA]/.test(label), latin = /[A-Za-z]{2}/.test(label);
        if (latin && !hebrew && lang !== 'en') out.push(`English label on a ${lang} element: ${label.slice(0, 50)}`);
        if (hebrew && !latin && lang !== 'he') out.push(`Hebrew label on a ${lang} element: ${label.slice(0, 50)}`);
        if (hebrew && latin) out.push(`label mixes two languages: ${label.slice(0, 60)}`);
      }
      return out;
    });
    expect(wrong).toEqual([]);
  });

  test('choosing a letter is announced, and the report says when it is busy', async ({ page }) => {
    const panel = page.locator('.letter-panel');
    await expect(panel).toHaveAttribute('aria-live', 'polite');
    await expect(panel.getByRole('heading', { level: 2 })).toContainText('Resh');
    const chet = page.getByRole('button', { name: 'Chet: what the Zohar says of this letter' });
    await chet.focus();
    await page.keyboard.press('Enter');
    await expect(chet).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.getByRole('heading', { level: 2 })).toContainText('Chet');
    // The large letter beside the heading is decoration; the heading names it.
    await expect(panel.locator('.panel-letter')).toHaveAttribute('aria-hidden', 'true');
    // While parts were still arriving the report was marked busy; now it is not.
    await expect(page.locator('.report')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('.bar [role="status"]')).toHaveCount(1);
  });
});

test.describe('the browser’s own accessibility tree', () => {
  test('agrees: one main, named passages, no plus or minus, three chart buttons', async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test read the tree it hands to a screen reader.');
    await page.goto('./' + STUDY);
    await settled(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Accessibility.enable');
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const seen = nodes.filter(n => !n.ignored).map(n => ({ role: String(n.role?.value ?? ''), name: String(n.name?.value ?? '') }));
    expect(seen.filter(n => n.role === 'main')).toHaveLength(1);
    expect(seen.filter(n => n.role === 'banner')).toHaveLength(1);
    expect(seen.filter(n => n.role === 'navigation').map(n => n.name)).toEqual(isMobile ? [] : ['Sections of this study']);
    expect(seen.filter(n => n.role === 'heading' && n.name === 'רחל בת לבן')).toHaveLength(1);
    const passages = seen.filter(n => n.role === 'DisclosureTriangle' && /^(Genesis|Zohar|Mishnah)/.test(n.name));
    expect(passages.length).toBeGreaterThan(10);
    for (const p of passages) expect(p.name).not.toMatch(/[+\u2212]/);
    expect(seen.filter(n => n.role === 'button' && /no verses/.test(n.name))).toHaveLength(0);
    expect(seen.filter(n => n.role === 'button' && /^(Genesis|I Samuel|Jeremiah): \d+ verses?$/.test(n.name)).length).toBeGreaterThanOrEqual(3);
    expect(seen.filter(n => n.role === 'button' && n.name === '')).toHaveLength(0);
    expect(seen.filter(n => n.role === 'link' && n.name === '')).toHaveLength(0);
    expect(seen.filter(n => n.role === 'link' && n.name === 'Open on Sefaria')).toHaveLength(0);   // each says which passage
  });
});
