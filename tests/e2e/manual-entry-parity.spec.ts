import {expect, test, type Page} from '@playwright/test';

// v1.4.12: the whole way from the hand-typed table to the answer, on the real page, nothing typed for the formula or the weight. The unit tests build their spectra themselves and had two marks the page never sets, so two
// faults were seen only on the released site. Table of 1-methoxy-2-propanol as in tests/v14/v1411Rules.test.ts (hand-written, not measured).
const H: [number, number, string][] = [[3.92, 1, 'm'], [3.38, 3, 's'], [3.34, 1, 'dd'], [3.19, 1, 'dd'], [2.8, 1, 'br s'], [1.13, 3, 'd']];
const IR: [number, number][] = [[3420, 20], [2974, 20], [2931, 25], [2890, 25], [2829, 40], [1457, 35], [1409, 55], [1376, 35], [1330, 60], [1274, 65], [1197, 35], [1140, 25], [1104, 5], [1086, 10], [1040, 40], [962, 40], [923, 45], [842, 50]];

async function add(page: Page, list: [number, number?][]) {
  const form = page.locator('form').filter({has: page.getByRole('button', {name: '新增標記'})}), nums = form.locator('input[type=number]');
  for (const [x, y] of list) { await nums.nth(0).fill(String(x)); await nums.nth(1).fill(y === undefined ? '' : String(y)); await form.getByRole('button', {name: '新增標記'}).click(); }
}
async function rows(page: Page, label: string) {
  const inputs = page.locator(`input[aria-label^="${label} 標記 "][aria-label$=" 位置"]`), out = new Map<number, string>();
  for (let i = 0; i < await inputs.count(); i++) out.set(parseFloat(await inputs.nth(i).inputValue()), (await inputs.nth(i).getAttribute('aria-label'))!.match(/標記 (\d+) 位置/)![1]);
  return out;
}

test('手動輸入峰表（含 br s 的 OH），不填分子式：1-甲氧基-2-丙醇在前 5 名', async ({page}) => {
  test.setTimeout(240_000);
  page.on('dialog', d => d.accept());
  await page.goto('/');
  await page.getByRole('button', {name: '重置空白未知物'}).click();
  await page.getByRole('button', {name: /^¹H NMR/}).first().click();
  await page.getByRole('button', {name: /建立 ¹H NMR 手動訊號工作表/}).click();
  await page.getByLabel('氘代溶劑', {exact: true}).selectOption('CDCl3');
  await page.locator('select').filter({has: page.locator('option[value="400"]')}).first().selectOption('400');
  await add(page, H.map(([x]) => [x]));
  const h = await rows(page, '1H_NMR');
  for (const [x, n, m] of H) { await page.getByLabel(`1H_NMR 標記 ${h.get(x)} 相對積分`, {exact: true}).fill(String(n)); await page.getByLabel(`1H_NMR 標記 ${h.get(x)} 多重性`, {exact: true}).selectOption(m); }
  await page.getByRole('button', {name: /^IR/}).first().click();
  await page.getByRole('button', {name: /建立 IR 手動訊號工作表/}).click();
  await add(page, IR);
  await page.getByLabel(`IR 標記 ${(await rows(page, 'IR')).get(3420)} 吸收帶形態`, {exact: true}).selectOption('broad');
  await page.getByRole('navigation', {name: 'Mode A 三頁流程'}).getByRole('button', {name: /^第 3 頁.*化學判讀/}).click();
  await page.getByRole('button', {name: '開始分析', exact: true}).click();
  await page.locator('[data-testid="analysis-control"][data-result-current="true"]').waitFor({timeout: 180_000});
  await page.getByRole('tab', {name: '預測結構'}).click();
  await expect(page.getByTestId('conclusion-block')).toContainText('COCC(C)O');
});

// v1.5.0: the same way with a 13C table. Usual literature values, not measured spectra.
test('手動輸入 IR、¹H、¹³C 峰表，不填分子式：雙酚 A 是第 1 名', async ({page}) => {
  test.setTimeout(240_000);
  page.on('dialog', d => d.accept());
  await page.goto('/');
  await page.getByRole('button', {name: '重置空白未知物'}).click();
  const h1: [number, number, string][] = [[9.2, 2, 's'], [6.98, 4, 'd'], [6.64, 4, 'd'], [1.53, 6, 's']];
  await page.getByRole('button', {name: /^¹H NMR/}).first().click();
  await page.getByRole('button', {name: /建立 ¹H NMR 手動訊號工作表/}).click();
  await page.getByLabel('氘代溶劑', {exact: true}).selectOption('DMSO-d6');
  await add(page, h1.map(([x]) => [x]));
  const h = await rows(page, '1H_NMR');
  for (const [x, n, m] of h1) { await page.getByLabel(`1H_NMR 標記 ${h.get(x)} 相對積分`, {exact: true}).fill(String(n)); await page.getByLabel(`1H_NMR 標記 ${h.get(x)} 多重性`, {exact: true}).selectOption(m); }
  await page.getByRole('button', {name: /^¹³C NMR/}).first().click();
  await page.getByRole('button', {name: /建立 ¹³C NMR 手動訊號工作表/}).click();
  await page.getByLabel('氘代溶劑', {exact: true}).selectOption('DMSO-d6');
  await add(page, [[154.9], [141.1], [127.3], [114.5], [41.0], [30.8]]);
  await page.getByRole('button', {name: /^IR/}).first().click();
  await page.getByRole('button', {name: /建立 IR 手動訊號工作表/}).click();
  await add(page, [[3350, 60], [3030, 85], [2970, 70], [1610, 60], [1600, 60], [1510, 15], [1440, 50], [1360, 60], [1240, 15], [1220, 20], [1175, 15], [1085, 70], [1010, 75], [825, 25], [565, 60]]);
  await page.getByLabel(`IR 標記 ${(await rows(page, 'IR')).get(3350)} 吸收帶形態`, {exact: true}).selectOption('broad');
  await page.getByRole('navigation', {name: 'Mode A 三頁流程'}).getByRole('button', {name: /^第 3 頁.*化學判讀/}).click();
  await page.getByRole('button', {name: '開始分析', exact: true}).click();
  await page.locator('[data-testid="analysis-control"][data-result-current="true"]').waitFor({timeout: 180_000});
  await page.getByRole('tab', {name: '預測結構'}).click();
  await expect(page.getByTestId('conclusion-block')).toContainText('CC(C)(c1ccc(O)cc1)c1ccc(O)cc1');
});
