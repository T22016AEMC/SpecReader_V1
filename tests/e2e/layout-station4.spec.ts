import {test, expect, type Page} from '@playwright/test';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {buildHarness} from '../integration/build-harness.mjs';
import {serveDir} from '../integration/static-server.mjs';

/**
 * v1.4.4 stop 4 in the real app (built, real tesseract axis reading): the simplified page layout, measured on synthetic pictures only
 * (canvas-drawn by the integration harness; never a real spectrum, nothing from SpecReader\benchmark\).
 * Screenshots go to notes/ui_auto/station4/; the click count of the shortest path is written to notes/ui_auto/station4/steps.json.
 */
const SHOT = 'notes/ui_auto/station4';
const cases = JSON.parse(readFileSync(path.join(process.cwd(), 'tests/integration/cases.json'), 'utf8')) as {id: string; spec: Record<string, unknown>}[];
const irSpec = cases.find(c => c.id === 'IR-break-1450x640-sans13')!.spec;
// ¹H at 400 MHz: J = 7 Hz = 0.0175 ppm; every line has the same width, so a signal's area is the sum of its line heights (0.16 per hydrogen)
const J = 7 / 400;
const lines: [number, number, number][] = [
  [0, 0.008, 0.16],
  [1.25 - J, 0.008, 0.12], [1.25, 0.008, 0.24], [1.25 + J, 0.008, 0.12],
  [2.15, 0.008, 0.48],
  [3.65 - 1.5 * J, 0.008, 0.04], [3.65 - 0.5 * J, 0.008, 0.12], [3.65 + 0.5 * J, 0.008, 0.12], [3.65 + 1.5 * J, 0.008, 0.04],
  [4.9 - J / 2, 0.008, 0.08], [4.9 + J / 2, 0.008, 0.08],
  [7.26, 0.008, 0.16],
];
const h1Spec = {id: 'H1-station4-2800x900', modality: '1H_NMR', width: 2800, height: 900, font: 'sans', fontPx: 14, hi: 12, lo: 0, labelStep: 1, frameStyle: 'axisOnly', unitLabel: 'Chemical Shift (ppm)', lines};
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

/** Drag both pictures into the bulk upload zone in one drop (what a user does with two files selected in the file manager). */
const dropFiles = async (page: Page, files: {name: string; b64: string}[]) => {
  await page.getByTestId('bulk-upload-zone').waitFor();
  await page.evaluate(list => {
    const dt = new DataTransfer();
    for (const f of list) {
      const bytes = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0));
      dt.items.add(new File([bytes], f.name, {type: 'image/png'}));
    }
    const zone = document.querySelector('[data-testid=bulk-upload-zone]')!;
    zone.dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}));
  }, files);
};

const FILES = () => [{name: 'synthetic_IR.png', b64: irPng}, {name: 'synthetic_1HNMR_CDCl3_400MHz.png', b64: h1Png}];
const slot = (page: Page, id: string) => page.getByTestId(`slot-row-${id}`);
const bothAutoCalibrated = async (page: Page) => {
  // both slots carry the auto-calibration tag (「自動校正（讀到 N 個刻度…」), i.e. the axis reading has finished for both
  await expect(slot(page, 'IR')).toContainText('自動校正（讀到', {timeout: 90000});
  await expect(slot(page, '1H_NMR')).toContainText('自動校正（讀到', {timeout: 90000});
};

test('layout: three columns at 1440, one-line peak rows, legend and explanation folded, evidence summary on pages 2 and 3', async ({page}) => {
  test.setTimeout(180000);
  mkdirSync(SHOT, {recursive: true});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await dropFiles(page, FILES());
  await bothAutoCalibrated(page);
  await slot(page, '1H_NMR').getByRole('button', {name: /^¹H NMR/}).click();
  await expect(page.getByTestId('observation-row').first()).toBeVisible({timeout: 60000});

  // --- three columns: left (280) / centre / right (380), side by side
  const left = (await page.getByTestId('page1-left').boundingBox())!;
  const centre = (await page.getByTestId('page1-center').boundingBox())!;
  const right = (await page.getByTestId('page1-right').boundingBox())!;
  expect(Math.round(left.width)).toBe(280);
  expect(Math.round(right.width)).toBe(380);
  expect(left.x + left.width).toBeLessThanOrEqual(centre.x);
  expect(centre.x + centre.width).toBeLessThanOrEqual(right.x);
  expect(Math.abs(left.y - centre.y)).toBeLessThan(2);
  expect(Math.abs(centre.y - right.y)).toBeLessThan(2);

  // --- left column: compact bulk zone, a vertical list of six rows, the evidence card at the bottom
  await expect(page.getByTestId('bulk-upload-zone')).toHaveAttribute('data-compact', 'true');
  await expect(page.getByTestId('bulk-upload-zone')).toContainText('＋再加入圖譜');
  const rows = page.getByRole('group', {name: '光譜檔案'}).locator('> div');
  await expect(rows).toHaveCount(6);
  const ys = await rows.evaluateAll(list => list.map(r => Math.round(r.getBoundingClientRect().top)));
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  expect(new Set(ys).size).toBe(6);
  await expect(slot(page, 'IR')).toContainText('synthetic_IR.png');
  await expect(slot(page, '1H_NMR')).toContainText('標記');
  await expect(page.getByTestId('evidence-center')).toContainText('Mode A 輸入證據中心');
  const ev = (await page.getByTestId('evidence-center').boundingBox())!;
  expect(ev.y).toBeGreaterThan((await rows.last().boundingBox())!.y);
  expect(ev.x + ev.width).toBeLessThanOrEqual(centre.x);

  // --- centre: calibration bar above the viewer, legend behind a button
  const bar = page.getByTestId('calibration-bar');
  await expect(bar).toHaveAttribute('data-state', 'AUTO');
  await expect(page.getByTestId('calibration-bar-state')).toContainText('自動校正待確認');
  await expect(page.getByTestId('calibration-bar-confirm')).toBeEnabled();
  await expect(page.getByRole('button', {name: '改用手動校正（前往第 2 頁）'})).toBeVisible();
  expect((await bar.boundingBox())!.y).toBeLessThan((await page.locator('[data-sr-viewer]').first().boundingBox())!.y);
  await expect(page.getByTestId('viewer-legend')).toBeHidden();
  expect(await page.getByTestId('viewer-legend').count()).toBe(1);
  await page.getByTestId('viewer-legend-toggle').click();
  await expect(page.getByTestId('viewer-legend')).toBeVisible();
  await expect(page.getByTestId('viewer-legend')).toContainText('原始像素標記');
  await page.getByTestId('viewer-legend-toggle').click();
  await expect(page.getByTestId('viewer-legend')).toBeHidden();

  // --- right: every mark is one line (same height for every row while its 明細 is closed); 明細 keeps the other fields
  await page.screenshot({path: `${SHOT}/_debug.png`});
  const heights = await page.getByTestId('observation-row').evaluateAll(list => list.map(r => Math.round(r.getBoundingClientRect().height)));
  expect(heights.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
  expect(Math.max(...heights)).toBeLessThanOrEqual(44);
  const firstRow = page.getByTestId('observation-row').first();
  await expect(firstRow.locator('details')).toHaveCount(1);
  await expect(firstRow.getByRole('button', {name: /刪除/})).toBeVisible();
  await expect(firstRow.getByTestId('peak-origin')).toHaveText('自動');
  await expect(page.getByTestId('auto-peaks-rerun')).toHaveText('自動尋峰');
  await expect(page.getByRole('button', {name: '自動尋峰', exact: true})).toHaveAttribute('title', /重新產生自動標記/);

  // --- top of page 1: one folded 說明, one dismissible status line, the two go-buttons in the same place
  await expect(page.getByTestId('page1-explain')).toBeHidden();
  expect(await page.getByTestId('page1-explain').count()).toBe(1);
  await page.getByTestId('page1-explain-toggle').click();
  await expect(page.getByTestId('page1-explain')).toBeVisible();
  await page.getByTestId('page1-explain-toggle').click();
  const nav = page.getByTestId('page1-nav');
  await expect(nav.getByRole('button', {name: /直接前往第 3 頁/})).toBeVisible();
  await expect(nav.getByRole('button', {name: /下一步：前往第 2 頁座標校正/})).toBeVisible();
  if (await page.getByTestId('page1-status').count()) {
    await page.getByTestId('page1-status').getByRole('button', {name: '關閉這則訊息'}).click();
    await expect(page.getByTestId('page1-status')).toHaveCount(0);
  }

  // --- screenshot 1: page 1, both pictures loaded, ¹H shown, auto calibration waiting for the user
  await page.getByTestId('observation-row').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('.sr-main-scroll')?.scrollTo(0, 0));
  await page.screenshot({path: `${SHOT}/page1-1440x1000.png`});

  // --- page 2: auto calibration succeeded → the manual forms are folded; "改用手動校正" opens them
  await page.getByRole('button', {name: /^第 2 頁.*座標校正/}).click();
  await expect(page.getByTestId('auto-calibration')).toHaveAttribute('data-status', 'APPLIED');
  await expect(page.getByTestId('manual-calibration')).toHaveAttribute('data-collapsed', 'true');
  await expect(page.getByTestId('manual-calibration')).toBeHidden();
  expect(await page.getByTestId('manual-calibration').count()).toBe(1);
  await expect(page.getByTestId('auto-calibration-confirm')).toBeVisible();
  await expect(page.getByTestId('auto-calibration-manual')).toBeVisible();
  await expect(page.getByTestId('page2-explain')).toBeHidden();
  // the evidence center is one line; its inputs are still in the page
  await expect(page.getByTestId('evidence-summary')).toContainText('分子式：未提供');
  await expect(page.getByTestId('evidence-summary')).toContainText('備註：無');
  expect(await page.getByLabel('分子式（選填）', {exact: true}).count()).toBe(1);
  expect(await page.getByLabel('其他化學證據備註（選填）', {exact: true}).count()).toBe(1);
  await page.evaluate(() => document.querySelector('.sr-main-scroll')?.scrollTo(0, 0));
  await page.screenshot({path: `${SHOT}/page2-1440x1000.png`});
  await page.getByTestId('auto-calibration-manual').click();
  await expect(page.getByTestId('manual-calibration')).toBeVisible();
  await expect(page.getByRole('button', {name: /套用兩點線性座標校正並轉換/})).toBeVisible();
  // the editor of the evidence center opens with 「編輯」
  await page.getByTestId('evidence-edit').click();
  await expect(page.getByLabel('分子式（選填）', {exact: true})).toBeVisible();
  await page.getByTestId('evidence-edit').click();

  // --- no horizontal overflow of the page at 1440
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('shortest path with both pictures: drop, check, (confirm), go to page 3, analyse - without ever opening page 2', async ({page}) => {
  test.setTimeout(240000);
  mkdirSync(SHOT, {recursive: true});
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const actions: string[] = [];
  const act = (name: string) => actions.push(name);
  let pageSwitches = 0;
  await page.goto('/');

  await dropFiles(page, FILES()); act('把兩張圖一起拖進上傳區（1 次拖放）');
  await bothAutoCalibrated(page);
  await expect(page.getByTestId('observation-row').first()).toBeVisible({timeout: 60000});
  // check: look at the screen (no click). Confirm the two auto calibrations from page 1 (optional)
  await slot(page, 'IR').getByRole('button', {name: /^IR/}).click(); act('點 IR 那一列（切換檢視的圖，檢查用）');
  await expect(page.getByTestId('calibration-bar')).toHaveAttribute('data-state', 'AUTO');
  await page.getByTestId('calibration-bar-confirm').click(); act('確認校正（IR）');
  await expect(page.getByTestId('calibration-bar')).toHaveAttribute('data-state', 'DONE');
  await slot(page, '1H_NMR').getByRole('button', {name: /^¹H NMR/}).click(); act('點 ¹H 那一列（切換檢視的圖，檢查用）');
  await expect(page.getByTestId('calibration-bar')).toHaveAttribute('data-state', 'AUTO');
  await page.getByTestId('calibration-bar-confirm').click(); act('確認校正（¹H）');
  await expect(page.getByTestId('calibration-bar')).toHaveAttribute('data-state', 'DONE');
  await expect(slot(page, 'IR')).toContainText('已由你校正');
  await expect(slot(page, '1H_NMR')).toContainText('已由你校正');
  await page.getByRole('button', {name: /直接前往第 3 頁/}).click(); pageSwitches++; act('直接前往第 3 頁（切頁 1 次）');
  await expect(page.getByText('化學判讀與結構推論（Interpretation）', {exact: false}).first()).toBeAttached();
  await page.getByRole('button', {name: '開始分析', exact: true}).click(); act('開始分析');
  await expect(page.getByTestId('analysis-control')).toHaveAttribute('data-result-current', 'true', {timeout: 120000});

  writeFileSync(`${SHOT}/steps.json`, JSON.stringify({actions, clicksAndDrops: actions.length, pageSwitches, visitedPage2: false}, null, 1));
  // screenshot 3: page 3, analysis done, 「預測結構」 tab
  await page.getByRole('tab', {name: '預測結構'}).click();
  await page.waitForTimeout(800);
  await page.screenshot({path: `${SHOT}/page3-1440x1000.png`});
  expect(errors).toEqual([]);
});

test('390×844: stacked layout (list, viewer, peak table folded to its count), step bar shortened', async ({browser}) => {
  test.setTimeout(180000);
  mkdirSync(SHOT, {recursive: true});
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}});
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await dropFiles(page, FILES());
  await bothAutoCalibrated(page);
  await slot(page, '1H_NMR').getByRole('button', {name: /^¹H NMR/}).click();
  await expect(page.getByTestId('peak-panel-toggle')).toBeVisible({timeout: 60000});

  // stacked: list above viewer above the peak table; each full width
  const left = (await page.getByTestId('page1-left').boundingBox())!;
  const centre = (await page.getByTestId('page1-center').boundingBox())!;
  const right = (await page.getByTestId('page1-right').boundingBox())!;
  expect(left.y + left.height).toBeLessThanOrEqual(centre.y + 1);
  expect(centre.y + centre.height).toBeLessThanOrEqual(right.y + 1);
  // the peak table is folded: only its count is shown, the rows are still in the page
  await expect(page.getByTestId('peak-panel-body')).toBeHidden();
  await expect(page.getByTestId('page1-right')).toContainText('筆');
  expect(await page.getByTestId('observation-row').count()).toBeGreaterThanOrEqual(5);
  await page.getByTestId('peak-panel-toggle').click();
  await expect(page.getByTestId('observation-row').first()).toBeVisible();
  await page.getByTestId('peak-panel-toggle').click();
  await expect(page.getByTestId('peak-panel-body')).toBeHidden();

  // step bar: only 1 / 2 / 3 and the current page name are visible; the full text is still in the page for screen readers
  const nav = page.getByRole('navigation', {name: 'Mode A 三頁流程'});
  await expect(nav.getByRole('button', {name: /^第 1 頁.*訊號標記/})).toBeVisible();
  await expect(nav.getByRole('button', {name: /^第 3 頁.*化學判讀/})).toBeVisible();
  // visible text only (the visually hidden spans are 1 px wide)
  const visible = await nav.evaluate(root => {
    const out: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement!;
      if ((n.textContent ?? '').trim() && el.getBoundingClientRect().width > 2) out.push((n.textContent ?? '').trim());
    }
    return out.join(' ');
  });
  expect(visible).toContain('訊號標記');
  expect(visible).not.toContain('座標校正');
  expect(visible).not.toContain('化學判讀與結構推論');
  expect(visible).toMatch(/1.*2.*3/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.evaluate(() => document.querySelector('.sr-main-scroll')?.scrollTo(0, 0));
  await page.screenshot({path: `${SHOT}/page1-390x844.png`});
  expect(errors).toEqual([]);
  await ctx.close();
});
