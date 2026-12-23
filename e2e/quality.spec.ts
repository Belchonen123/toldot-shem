// Accessibility audit, recovery from a dead connection, and the printed PDF.
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import { cacheSefaria, expect, settled, STUDY, test } from './fixtures';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const describe = (v: { id: string; impact?: string | null; help: string; nodes: { target: unknown; failureSummary?: string }[] }[]) =>
  v.map(x => `${x.impact} ${x.id}: ${x.help}\n` + x.nodes.slice(0, 4).map(n => `   ${JSON.stringify(n.target)} ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 200)}`).join('\n')).join('\n');

test.describe('accessibility audit (axe, WCAG 2.2 A and AA)', () => {
  test('first page has no violations', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2200); // the entrance has finished
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(describe(violations)).toBe('');
  });

  test('first page with the letter board, a suggestion and an error showing has no violations', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Open the letter board' }).click();
    await page.getByLabel('Hebrew name', { exact: true }).fill('David');
    await expect(page.locator('.suggestions .chip').first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Study this name' }).click();
    await expect(page.locator('#given-error')).not.toBeEmpty();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(describe(violations)).toBe('');
  });

  test('a loaded study has no violations', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('רחל');
    await page.locator('#link').selectOption('bat');
    await page.locator('#parent').fill('לבן');
    await page.getByLabel('Date of birth').fill('2015-06-10');
    await page.getByRole('button', { name: 'Study this name' }).click();
    await settled(page);
    await page.waitForTimeout(2200);
    // Open one of everything that opens, so its contents are audited too.
    await page.evaluate(() => {
      document.querySelectorAll<HTMLDetailsElement>('details.more, details.table-view').forEach(d => { d.open = true; });
      [...document.querySelectorAll<HTMLDetailsElement>('details.source:not([open])')].slice(0, 6).forEach(d => { d.open = true; });
    });
    await expect(page.locator('.loading')).toHaveCount(0, { timeout: 120_000 });
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(describe(violations)).toBe('');
  });
});

test.describe('when the connection fails', () => {
  test('each part says so and offers to try again, and trying again works', async ({ browser }, info) => {
    test.skip(info.project.name !== 'chromium' && info.project.name !== 'webkit', 'one desktop engine of each family is enough here');
    const context = await browser.newContext({ baseURL: 'http://localhost:5181/toldot-shem/' });
    const page = await context.newPage();
    await context.route('https://www.sefaria.org/api/**', route => route.abort('internetdisconnected'));
    await page.goto('./#/study?n=' + encodeURIComponent('רחל'));

    // The Tanakh counts need no connection at all.
    await expect(page.locator('[id="w-רחל"]')).toContainText('stands in 30 verses');
    // Everything that needs Sefaria fails in plain words, without hanging.
    await expect(page.locator('.loading')).toHaveCount(0, { timeout: 60_000 });
    const failed = page.locator('.failed');
    expect(await failed.count()).toBeGreaterThan(3);
    await expect(failed.first()).toContainText('Could not reach Sefaria');
    await expect(failed.first().getByRole('button', { name: 'Try again' })).toBeVisible();

    // The connection comes back.
    await context.unroute('https://www.sefaria.org/api/**');
    await cacheSefaria(context);
    await page.waitForTimeout(8500); // the app stops assuming the network is down
    await page.locator('.letter-panel .failed').first().getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.letter-panel .source-en').first()).toContainText('Shin', { timeout: 60_000 });
    await context.close();
  });
});

test.describe('the printed study', () => {
  test('is written to a PDF for inspection', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium', 'only Chromium can write a PDF');
    await page.goto('./' + STUDY);
    await settled(page);
    await page.waitForTimeout(2200);
    const out = path.join('e2e', 'out');
    fs.mkdirSync(out, { recursive: true });
    const file = path.join(out, 'study.pdf');
    await page.pdf({ path: file, format: 'Letter', printBackground: true, preferCSSPageSize: true });
    expect(fs.statSync(file).size).toBeGreaterThan(60_000);
  });
});
