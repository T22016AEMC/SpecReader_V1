import {test, expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import path from 'node:path';

/**
 * v1.4.7: the optional 「分子量（選填）」 box on page 1 and its echo in the evidence summary (pages 2 and 3).
 * Screen only: no spectrum is loaded and no structure analysis is run (page 3 is only opened, never started).
 * Screenshots of the box at 1440 and 1024 wide go to ../notes/v1.4.7/screens/ (outside the repository).
 */
const SHOTS = path.resolve(process.cwd(), '..', 'notes', 'v1.4.7', 'screens');

test('molecular weight box: label, problem note, evidence summary, formula wins', async ({page}) => {
  mkdirSync(SHOTS, {recursive: true});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');

  // a. page 1 has the box, found by its label
  const weight = page.getByLabel('分子量（選填）', {exact: true});
  await expect(weight).toBeVisible();
  await expect(page.getByTestId('weight-problem')).toHaveCount(0);

  // b. text that is not a single number: the note appears
  await weight.fill('約390');
  await expect(page.getByTestId('weight-problem')).toBeVisible();

  // c. a plain number: the note goes away
  await weight.fill('228');
  await expect(page.getByTestId('weight-problem')).toHaveCount(0);

  // f. screenshots of the box (page 1, value 228) at 1440 and 1024 wide
  for (const width of [1440, 1024]) {
    await page.setViewportSize({width, height: 1000});
    await weight.scrollIntoViewIfNeeded();
    await expect(weight).toBeVisible();
    await page.screenshot({path: path.join(SHOTS, `molecular-weight-${width}.png`)});
  }
  await page.setViewportSize({width: 1440, height: 1000});

  // d. page 3: the evidence summary carries the weight (opening the page does not start an analysis)
  const nav = page.getByRole('navigation', {name: 'Mode A 三頁流程'});
  await nav.getByRole('button', {name: /^第 3 頁.*化學判讀/}).click();
  await expect(page.getByTestId('evidence-summary')).toContainText('分子量：228');
  await expect(page.getByTestId('evidence-summary')).not.toContainText('已填分子式，不使用');

  // e. back on page 1, a typed formula: the summary says the weight is not used
  await nav.getByRole('button', {name: /^第 1 頁.*訊號標記/}).click();
  await page.getByLabel('分子式（選填）', {exact: true}).fill('C15H16O2');
  await nav.getByRole('button', {name: /^第 3 頁.*化學判讀/}).click();
  await expect(page.getByTestId('evidence-summary')).toContainText('已填分子式，不使用');
  await expect(page.getByTestId('evidence-summary')).toContainText('分子量：228');

  expect(errors).toEqual([]);
});
