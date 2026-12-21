import {test, expect} from '@playwright/test';

// v1.4.5 (1b): a Mode B input that could be a SMILES or a molecular formula (CO, CN ...) is not guessed. The page says so and offers two buttons; the chosen type is used.
test('Mode B：CO 無法判斷類型 → 顯示提示與兩個按鈕，按所選類型處理', async ({page}) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', {name: 'Mode B：輸入結構 → 預測光譜'}).click();

  // 1) CO -> prompt, nothing predicted yet
  await page.getByTestId('modeb-structure-input').fill('CO');
  await page.getByTestId('modeb-run-prediction').click();
  await expect(page.getByTestId('modeb-ambiguous-prompt')).toBeVisible();
  await expect(page.getByTestId('modeb-input-error')).toContainText('無法判斷這是結構還是分子式');
  await expect(page.getByTestId('modeb-ambiguous-as-smiles')).toHaveText('當作結構（SMILES）');
  await expect(page.getByTestId('modeb-ambiguous-as-formula')).toHaveText('當作分子式');

  // 2) as a structure (SMILES): the prompt goes away and methanol (CH4O) is predicted
  await page.getByTestId('modeb-ambiguous-as-smiles').click();
  await expect(page.getByTestId('modeb-ambiguous-prompt')).toHaveCount(0);
  await expect(page.getByText('CH4O', {exact: false}).first()).toBeVisible();

  // 3) the same text as a formula: carbon monoxide has no connectivity, so Mode B says it is formula-only
  await page.getByTestId('modeb-structure-input').fill('CN');
  await page.getByTestId('modeb-run-prediction').click();
  await expect(page.getByTestId('modeb-ambiguous-prompt')).toBeVisible();
  await page.getByTestId('modeb-ambiguous-as-formula').click();
  await expect(page.getByTestId('modeb-input-error')).toContainText('僅為分子式');
  await expect(page.getByTestId('modeb-ambiguous-prompt')).toHaveCount(0);

  // 4) a ring SMILES that used to be read as a formula is a structure, no prompt
  await page.getByTestId('modeb-structure-input').fill('C1CC2CCC1C2');
  await page.getByTestId('modeb-run-prediction').click();
  await expect(page.getByTestId('modeb-ambiguous-prompt')).toHaveCount(0);
  await expect(page.getByText('C7H12', {exact: false}).first()).toBeVisible();
  expect(errors).toEqual([]);
});
