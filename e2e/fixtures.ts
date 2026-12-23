// Shared setup for the end-to-end checks.
//
// Sefaria limits bursts, and five browser profiles each load whole studies, so
// answers from Sefaria are kept on disk and reused: each distinct request is
// made once, by whichever profile asks first. One request per study is always
// sent by the browser itself, untouched, so that every engine proves it can
// reach Sefaria across origins on its own.
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CACHE = path.join('e2e', '.cache');
/** The Zohar on Shin, Kof and Resh: the first passage a study of רחל asks for. Always live. */
export const LIVE = /Introduction_6\.24\b/;

export async function cacheSefaria(context: BrowserContext): Promise<void> {
  fs.mkdirSync(CACHE, { recursive: true });
  await context.route('https://www.sefaria.org/api/**', async route => {
    const req = route.request();
    if (LIVE.test(req.url())) { await route.continue(); return; }
    const key = crypto.createHash('sha1').update(`${req.method()} ${req.url()} ${req.postData() ?? ''}`).digest('hex');
    const file = path.join(CACHE, `${key}.json`);
    const headers = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' };
    if (fs.existsSync(file)) {
      const hit = JSON.parse(fs.readFileSync(file, 'utf8')) as { status: number; body: string };
      await route.fulfill({ status: hit.status, headers, body: hit.body });
      return;
    }
    await new Promise(r => setTimeout(r, 700)); // a first-time request goes out politely
    const res = await route.fetch();
    const body = await res.text();
    if (res.ok()) fs.writeFileSync(file, JSON.stringify({ status: res.status(), body }));
    await route.fulfill({ status: res.status(), headers, body });
  });
}

export interface Trouble { errors: string[] }

export const test = base.extend<{ trouble: Trouble }>({
  context: async ({ context }, use) => {
    await cacheSefaria(context);
    await use(context);
    await context.unrouteAll({ behavior: 'ignoreErrors' }); // a study still loading when its test ends is not a failure
  },
  trouble: async ({ page }, use) => {
    const trouble: Trouble = { errors: [] };
    page.on('pageerror', e => trouble.errors.push(`page error: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') trouble.errors.push(`console: ${m.text()}`); });
    await use(trouble);
  },
});
export { expect };

export const STUDY = '#/study?n=' + encodeURIComponent('רחל') + '&p=' + encodeURIComponent('לבן') + '&k=bat&e=Rachel+bat+Lavan';

/** Wait until nothing on the page is still being fetched. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('[id="w-רחל"]')).toBeVisible();
  await expect(page.locator('.loading')).toHaveCount(0, { timeout: 120_000 });
}
