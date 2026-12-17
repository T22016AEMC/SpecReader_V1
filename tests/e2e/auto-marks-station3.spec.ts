import {test, expect, type Page} from '@playwright/test';
import {readFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {buildHarness} from '../integration/build-harness.mjs';
import {serveDir} from '../integration/static-server.mjs';

/**
 * v1.4.4 stop 3 in the real app (built, real tesseract axis reading): synthetic pictures drawn on a canvas (never a real spectrum) are uploaded, calibrated by the axis reading and marked automatically.
 * Screenshots (1440×1000) go to notes/ui_auto/station3/.
 */
const SHOT = 'notes/ui_auto/station3';
const cases = JSON.parse(readFileSync(path.join(process.cwd(), 'tests/integration/cases.json'), 'utf8')) as {id: string; spec: Record<string, unknown>}[];
const irSpec = cases.find(c => c.id === 'IR-break-1450x640-sans13')!.spec;
// ¹H at 300 MHz: J = 7 Hz = 0.0233 ppm; every line has the same width, so a signal's area is the sum of its line heights (0.16 per hydrogen)
const J = 7 / 300;
const lines: [number, number, number][] = [
  [0, 0.008, 0.16],                                                          // TMS
  [1.25 - J, 0.008, 0.12], [1.25, 0.008, 0.24], [1.25 + J, 0.008, 0.12],     // t, 3H
  [2.15, 0.008, 0.48],                                                       // s, 3H
  [3.65 - 1.5 * J, 0.008, 0.04], [3.65 - 0.5 * J, 0.008, 0.12], [3.65 + 0.5 * J, 0.008, 0.12], [3.65 + 1.5 * J, 0.008, 0.04], // q, 2H
  [4.9 - J / 2, 0.008, 0.08], [4.9 + J / 2, 0.008, 0.08],                    // d, 1H
  [7.26, 0.008, 0.16],                                                       // CDCl3 residual
];
const h1Spec = {id: 'H1-station3-2800x900', modality: '1H_NMR', width: 2800, height: 900, font: 'sans', fontPx: 14, hi: 12, lo: 0, labelStep: 1, frameStyle: 'axisOnly', unitLabel: 'Chemical Shift (ppm)', lines};
let irPng = '', h1Png = '';

test.beforeAll(async ({browser}) => {
  const dir = await buildHarness(process.cwd());
  const s = await serveDir(dir);
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${s.port}/harness.html`);
  const draw = (spec: unknown) => page.evaluate(sp => (window as any).SpecAuto.drawSynthetic(sp).canvas.toDataURL('image/png'), spec);
  irPng = (await draw(irSpec)).split(',')[1];
  h1Png = (await draw(h1Spec)).split(',')[1];
  await page.close();
  s.server.close();
});

const upload = async (page: Page, index: number, name: string, b64: string) =>
  page.locator('input[type=file]').nth(index).setInputFiles({name, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64')});
const rows = (page: Page) => page.getByTestId('observation-row');

test('IR picture: calibrated by the axis reading, marked automatically, manual mark kept, switch and confirmation', async ({page}) => {
  test.setTimeout(120000);
  mkdirSync(SHOT, {recursive: true});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await upload(page, 0, 'synthetic_IR.png', irPng);
  // the marks appear by themselves once the axis reading has calibrated the picture (no click)
  await expect(rows(page).first()).toBeVisible({timeout: 60000});
  const n = await rows(page).count();
  expect(n).toBeGreaterThanOrEqual(5);
  await expect(page.getByTestId('peak-origin').first()).toHaveText('自動');
  await expect(page.getByTestId('auto-peaks-switch')).toBeChecked();
  // stop 4 (decision 1 of document 89): ir-original-baseline finds this button by the exact name 自動尋峰, so the visible text and the accessible name are both 自動尋峰; the title says what it does
  await expect(page.getByTestId('auto-peaks-rerun')).toHaveText('自動尋峰');
  await expect(page.getByRole('button', {name: '自動尋峰', exact: true})).toBeVisible();
  // a mark of my own: a click on the picture; it is labelled 手動 and keeps the user colour
  const autoCount = await page.getByTestId('peak-origin').filter({hasText: '自動'}).count();
  const img = page.getByAltText('synthetic_IR.png', {exact: true});
  await img.scrollIntoViewIfNeeded();
  const box = (await img.boundingBox())!;
  // somewhere on the plot, away from the automatic marks' own dots
  await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.30);
  await expect(page.getByTestId('peak-origin').filter({hasText: '手動'})).toHaveCount(1);
  await expect(page.getByTestId('peak-origin').filter({hasText: '自動'})).toHaveCount(autoCount);
  await page.getByTestId('auto-peaks-rerun').scrollIntoViewIfNeeded();
  await page.screenshot({path: `${SHOT}/ir-after-auto-marking.png`});
  // confirm all: still automatic, button goes inactive
  await expect(page.getByTestId('auto-peaks-confirm-all')).toBeEnabled();
  await page.getByTestId('auto-peaks-confirm-all').click();
  await expect(page.getByTestId('auto-peaks-confirm-all')).toBeDisabled();
  await expect(page.getByTestId('peak-origin').filter({hasText: '自動'})).toHaveCount(autoCount);
  // re-marking keeps the manual mark and does not duplicate
  await page.getByTestId('auto-peaks-rerun').click();
  await expect(page.getByTestId('peak-origin').filter({hasText: '手動'})).toHaveCount(1);
  // switch off: unedited automatic marks go, the manual one stays; nothing comes back by itself
  await page.getByTestId('auto-peaks-switch').uncheck();
  await expect(page.getByTestId('peak-origin').filter({hasText: '自動'})).toHaveCount(0);
  await expect(page.getByTestId('peak-origin').filter({hasText: '手動'})).toHaveCount(1);
  await page.getByTestId('auto-peaks-switch').check();
  await expect(page.getByTestId('peak-origin').filter({hasText: '自動'}).first()).toBeVisible();
  // delete one automatic mark; re-marking and switch off→on do not bring it back
  const before = await rows(page).count();
  await rows(page).first().getByRole('button', {name: /刪除/}).click();
  await expect(rows(page)).toHaveCount(before - 1);
  await page.getByTestId('auto-peaks-rerun').click();
  await expect(rows(page)).toHaveCount(before - 1);
  await page.getByTestId('auto-peaks-switch').uncheck();
  await page.getByTestId('auto-peaks-switch').check();
  await expect(rows(page).first()).toBeVisible();
  expect(await rows(page).count()).toBeLessThanOrEqual(before - 1);
  expect(errors).toEqual([]);
});

test('1H picture: lines, multiplicity and integrals after the axis reading; data check lines', async ({page}) => {
  test.setTimeout(120000);
  mkdirSync(SHOT, {recursive: true});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  // the file name carries solvent and frequency (stop 2 prefill): CDCl3, 300 MHz
  await upload(page, 1, 'synthetic_1HNMR_CDCl3_300MHz.png', h1Png);
  await expect(rows(page).first()).toBeVisible({timeout: 60000});
  // the upload already puts one mark per traced line on the default axis; wait for the axis reading, which makes them again with the calibrated axis, frequency and solvent
  await expect(page.getByText(/自動校正（讀到/).first()).toBeVisible({timeout: 60000});
  await expect(page.getByTestId('peak-origin').first()).toHaveText('自動');
  await expect.poll(async () => (await page.getByLabel(/多重性$/).evaluateAll(els => els.map(e => (e as HTMLSelectElement).value))).some(v => v !== 'unresolved'), {timeout: 30000}).toBe(true);
  const n = await rows(page).count();
  expect(n).toBeGreaterThanOrEqual(5);
  // multiplicity and integral columns are filled for at least some signals
  const mult = await page.getByLabel(/多重性$/).evaluateAll(els => els.map(e => (e as HTMLSelectElement).value));
  const integ = await page.getByLabel(/相對積分$/).evaluateAll(els => els.map(e => (e as HTMLInputElement).value));
  console.log('multiplicity', mult.join(','), 'integral', integ.join(','));
  expect(mult.some(v => ['s', 'd', 't', 'q', 'm'].includes(v))).toBe(true);
  await page.getByTestId('auto-peaks-rerun').scrollIntoViewIfNeeded();
  await page.screenshot({path: `${SHOT}/h1-after-auto-marking.png`});
  // result page: data check lines
  await page.getByRole('button', {name: /^第 3 頁/}).click();
  const note = page.getByTestId('data-check-note-auto-peaks');
  await expect(note).toContainText('個是自動偵測、未確認');
  await page.getByRole('button', {name: '展開資料檢查明細'}).click();
  await expect(page.getByTestId('data-check-detail')).toContainText('¹H 積分與多重性為自動估計，請檢查');
  await page.screenshot({path: `${SHOT}/data-check-expanded.png`});
  expect(errors).toEqual([]);
});
