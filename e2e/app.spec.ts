// The whole app, used the way a person uses it, in every browser profile.
import fs from 'node:fs';
import { expect, settled, STUDY, test } from './fixtures';

test.describe('first page', () => {
  test('opens, shows its form, and loads its Hebrew type', async ({ page, trouble }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1, name: 'Study a Hebrew name' })).toBeVisible();
    await expect(page.getByLabel('Hebrew name', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Date of birth')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Study this name' })).toBeVisible();
    // The title in the ring is set in the Hebrew face the app ships, not a fallback.
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check("500 48px 'Frank Ruhl Libre Variable'", 'תולדות שם'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    expect(trouble.errors).toEqual([]);
  });

  test('a name typed in English is offered in Hebrew, without a title attached', async ({ page }) => {
    await page.goto('./');
    const name = page.getByLabel('Hebrew name', { exact: true });
    await name.fill('David');
    const chip = page.locator('.suggestions .chip').first();
    await expect(chip).toContainText('דוד', { timeout: 30_000 });
    await chip.click();
    await expect(name).toHaveValue('דוד');
  });

  test('the letter board writes a name and keeps focus on the board', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Open the letter board' }).click();
    // By pointer.
    for (const name of ['Letter Resh ר', 'Letter Chet ח']) await page.getByRole('button', { name, exact: true }).click();
    expect(await page.evaluate(() => document.activeElement?.id)).not.toBe('given'); // focus was not pulled back to the field
    // By keyboard: the key keeps focus, so the next letter is one key press away.
    const lamed = page.getByRole('button', { name: 'Letter Lamed ל', exact: true });
    await lamed.focus();
    await page.keyboard.press('Enter');
    await expect(lamed).toBeFocused();
    await expect(page.getByLabel('Hebrew name', { exact: true })).toHaveValue('רחל');
    await expect(page.locator('.preview .name-given')).toHaveText('רחל');
  });

  test('says what is wrong when the name is not in Hebrew letters', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('Rachel');
    await page.getByRole('button', { name: 'Study this name' }).click();
    await expect(page.locator('#given-error')).toContainText('Hebrew letters');
    await expect(page).toHaveURL(/toldot-shem\/(#\/)?$/);
  });
});

test.describe('a study', () => {
  test('is built from the form, end to end', async ({ page, trouble }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('רחל');
    await page.locator('#link').selectOption('bat');
    await page.locator('#parent').fill('לבן');
    await page.locator('#english').fill('Rachel bat Lavan');
    await page.getByLabel('Date of birth').fill('2015-06-10');
    await page.getByRole('button', { name: 'Study this name' }).click();

    // The address carries the name and never the date.
    await expect(page).toHaveURL(/#\/study\?n=/);
    expect(page.url()).not.toContain('2015');

    // The cover: the name in letters, each one a button.
    await expect(page.getByRole('heading', { level: 1, name: 'רחל בת לבן' })).toBeVisible();
    const resh = page.getByRole('button', { name: 'Resh: what the Zohar says of this letter' }).first();
    await expect(resh).toHaveAttribute('aria-pressed', 'true');
    await expect(resh).toHaveCSS('opacity', '1');

    // The Zohar on the first letter, fetched by this browser itself from Sefaria.
    await expect(page.locator('.letter-panel .source-en').first()).toContainText('Shin', { timeout: 60_000 });
    await expect(page.locator('.letter-panel .credit').first()).toContainText('Soncino Press, 1933, Public Domain');
    await expect(page.locator('.letter-panel .source-note').first()).toContainText('states no licence');

    // Another letter.
    await page.getByRole('button', { name: 'Chet: what the Zohar says of this letter' }).click();
    await expect(page.locator('.panel-title')).toContainText('Chet');
    await expect(page.locator('.letter-panel .source-en').first()).toContainText('Heth', { timeout: 60_000 });

    await settled(page);

    // Tanakh.
    const unit = page.locator('[id="w-רחל"]');
    await expect(unit).toContainText('stands in 30 verses of Tanakh, across 3 books');
    await expect(unit.locator('.chart-readout')).toHaveText('Most often in Genesis: 28 verses');
    await expect(unit.locator('.source[open] mark').first()).toBeVisible();

    // The person, and the two names together.
    await expect(unit).toContainText('Who carried the name');
    await expect(unit.locator('.topic-desc')).toContainText('matriarchs');
    await expect(page.locator('#whole')).toContainText('Genesis 29:10');
    await expect(page.locator('.relations')).toContainText('Rachel is a child of Laban');

    // The Zohar and the Sages on the spelling.
    await expect(unit.getByRole('heading', { name: 'In the Zohar' })).toBeVisible();
    await expect(unit.locator('.shelf .source').first()).toBeVisible();

    // A verse for the name, the day of birth, the method.
    await expect(page.locator('#verse')).toContainText('Rashi on Micah 6:9:4');
    await expect(page.locator('#verse .verse-list .source')).toHaveCount(6);
    const birth = page.locator('#birth');
    await expect(birth).toContainText('23 Sivan 5775');
    await expect(birth).toContainText("Sh'lach");
    await expect(birth).toContainText('for a girl');
    await expect(birth).not.toContainText('for a boy');
    await expect(birth.locator('table.dates tbody tr')).toHaveCount(10);
    await expect(page.locator('#method')).toContainText('23,206 verse records');

    await expect(page.locator('.failed')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    expect(trouble.errors).toEqual([]);
  });

  test('opens from a shared link and can be used from the keyboard', async ({ page, isMobile }) => {
    await page.goto('./' + STUDY);
    await settled(page);

    // The skip link takes focus, and using it moves focus into the report.
    const skip = page.getByRole('link', { name: 'Skip the letters and go to the report' });
    await skip.focus();
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#whole')).toBeFocused();

    // The chart is one stop; the arrow keys walk the books.
    const chart = page.locator('[id="w-רחל"] .chart');
    await expect(chart.locator('.col[tabindex="0"]')).toHaveCount(1);
    await chart.locator('.col[tabindex="0"]').focus();
    await expect(chart.locator('.chart-readout')).toHaveText('Genesis: 28 verses');
    // Only the books that have the word are stops: Genesis, I Samuel, Jeremiah. The 36 empty books are passed over.
    await page.keyboard.press('ArrowRight');
    await expect(chart.locator('.chart-readout')).toHaveText('I Samuel: 1 verse');
    await page.keyboard.press('End');
    await expect(chart.locator('.chart-readout')).toHaveText('Jeremiah: 1 verse');
    await page.keyboard.press('Home');
    await expect(chart.locator('.chart-readout')).toHaveText('Genesis: 28 verses');
    await expect(chart.locator('.col[tabindex="0"]')).toHaveCount(1);

    // A passage opens and closes with the keyboard.
    const closed = page.locator('#verse .verse-list .source').first();
    await closed.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(closed).toHaveAttribute('open', '');
    await expect(closed.locator('.source-he')).toBeVisible({ timeout: 60_000 });

    if (!isMobile) await expect(page.getByRole('navigation', { name: 'Sections of this study' })).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
  });

  test('saves the birthdays as a calendar file', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('רחל');
    await page.getByLabel('Date of birth').fill('2015-06-10');
    await page.getByRole('button', { name: 'Study this name' }).click();
    const button = page.getByRole('button', { name: 'Save these dates as a calendar file' });
    await expect(button).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    expect(download.suggestedFilename()).toBe('hebrew-birthday.ics');
    const text = fs.readFileSync(await download.path(), 'utf8');
    expect(text.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(10);
    // Every event has its own ID, made from the person and the Hebrew year, not from its place in the list.
    const ids = [...text.matchAll(/^UID:(.+)$/gm)].map(m => m[1].trim());
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) expect(id).toMatch(/^birthday-57\d\d-[0-9a-z]+@toldot-shem$/);
    // The form was left on "son of" with no parent's name, which says nothing, so both ages are given.
    await expect(page.locator('#birth')).toContainText('for a girl');
    await expect(page.locator('#birth')).toContainText('for a boy');
  });

  test('a daughter with no parent named gets the twelfth birthday, not the thirteenth', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('רחל');
    await page.getByLabel('Son of or daughter of').selectOption('bat');
    await page.getByLabel('Date of birth').fill('2015-06-10');
    await page.getByRole('button', { name: 'Study this name' }).click();
    const birth = page.locator('#birth');
    await expect(birth).toContainText('twelfth Hebrew birthday');
    await expect(birth).not.toContainText('thirteenth');
    // The name itself carries no dangling "daughter of".
    await expect(page.locator('.cover .name')).not.toContainText('בת');
    // The choice survives a reload and coming back to the form.
    await page.reload();
    await expect(page.locator('#birth')).toContainText('twelfth Hebrew birthday');
    await expect(page.locator('#birth')).not.toContainText('thirteenth');
  });

  test('keeps a birth date with the study it was entered for', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('רחל');
    await page.getByLabel('Date of birth').fill('2015-06-10');
    await page.getByRole('button', { name: 'Study this name' }).click();
    await expect(page.locator('#birth')).toContainText('23 Sivan 5775');
    await page.goto('./#/study?n=' + encodeURIComponent('משה'));
    await expect(page.locator('#birth')).toContainText('Add a date of birth');
    await page.goBack();
    await expect(page.locator('#birth')).toContainText('23 Sivan 5775');
  });

  test('refuses a year the calendar cannot mean', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Hebrew name', { exact: true }).fill('רחל');
    await page.getByLabel('Date of birth').fill('1700-01-01');
    await page.getByRole('button', { name: 'Study this name' }).click();
    await expect(page.locator('#birth-error')).toContainText('between 1800 and 2200');
    await expect(page).not.toHaveURL(/study/);
  });
});

test.describe('on paper', () => {
  test('print styles hide the controls and keep the study', async ({ page }) => {
    await page.goto('./' + STUDY);
    await settled(page);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.bar')).toBeHidden();
    await expect(page.locator('.skip')).toBeHidden();
    await expect(page.locator('h1.name')).toBeVisible();
    await expect(page.locator('#method')).toBeVisible();
    await expect(page.locator('.letter').first()).toHaveCSS('opacity', '1');
  });
});
