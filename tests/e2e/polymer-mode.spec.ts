import {test, expect, type Page} from '@playwright/test';
import {openTab} from './helpers/ui';

// v1.4.9: the 「這是聚合物」 box. The tables are those of a measured PMMA.
const BANDS = [[2998, 57], [2952, 67], [1733, 95], [1484, 62], [1449, 74], [1387, 55], [1270, 74], [1243, 86], [1194, 83], [1149, 88], [989, 52], [841, 38], [751, 42]];
/** A curve, so that the automatic marking finds the bands as it does in a real file. */
const IR = 'wavenumber,absorbance\n' + Array.from({length: 1801}, (_, i) => 4000 - 2 * i).map(x => `${x},${(BANDS.reduce((t, [c, h]) => Math.max(t, h / (1 + ((x - c) / 9) ** 2)), 0) / 100 + 0.01).toFixed(4)}`).join('\n');
const H1 = 'ppm,intensity,integration,multiplicity,J\n3.58,100,3,s,\n1.92,30,0.7,m,\n1.81,45,1.3,m,\n1.00,45,1.2,m,\n0.83,70,1.8,m,';
async function load(page: Page) {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles({name: 'observed-ir.csv', mimeType: 'text/csv', buffer: Buffer.from(IR)});
  await page.locator('input[type=file]').nth(1).setInputFiles({name: 'observed-1h.csv', mimeType: 'text/csv', buffer: Buffer.from(H1)});
}
const analyse = async (page: Page) => {
  await page.getByRole('button', {name: '開始分析', exact: true}).click();
  await expect(page.getByTestId('analysis-control')).toHaveAttribute('data-result-current', 'true', {timeout: 90000});
};

test('勾選聚合物：列出重複單元；取消勾選後結果標為舊的，重新分析回到一般候選', async ({page}) => {
  test.setTimeout(200000); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await load(page);
  await page.getByRole('checkbox', {name: /這是聚合物/}).check();
  if (process.env.SHOT) await page.screenshot({path: `${process.env.SHOT}/page1.png`});
  await page.getByRole('button', {name: /^第 3 頁.*化學判讀/}).click();
  await analyse(page);
  await openTab(page, '預測結構');
  await expect(page.getByTestId('polymer-result')).toBeVisible();
  await expect(page.getByTestId('polymer-card')).toHaveCount(5);
  await expect(page.getByTestId('polymer-card').first()).toContainText('PMMA');
  await expect(page.getByTestId('polymer-card').first().locator('svg')).toBeVisible();
  await expect(page.getByTestId('conclusion-block')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({path: `${process.env.SHOT}/pred.png`, fullPage: true});
  await openTab(page, '分子式與搜尋');
  await expect(page.getByTestId('formula-polymer-note')).toBeVisible();
  if (process.env.SHOT) await page.screenshot({path: `${process.env.SHOT}/formula.png`});
  await openTab(page, '診斷');
  if (process.env.SHOT) await page.screenshot({path: `${process.env.SHOT}/diag.png`, fullPage: true});
  await page.getByTestId('evidence-edit').click();
  if (process.env.SHOT) await page.screenshot({path: `${process.env.SHOT}/edit.png`});
  await page.getByRole('checkbox', {name: /這是聚合物/}).uncheck();
  await expect(page.getByTestId('analysis-control')).toHaveAttribute('data-result-current', 'false');
  await analyse(page);
  await openTab(page, '預測結構');
  await expect(page.getByTestId('polymer-result')).toHaveCount(0);
  await expect(page.getByTestId('conclusion-block')).toBeVisible();
  expect(errors).toEqual([]);
});
