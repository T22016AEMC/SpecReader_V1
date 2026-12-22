# 52 種化合物掃描（compound sweep）

## 用途

發佈前的第二道名次檢查。把程式自己預測的 52 種常見化合物（`tests/compound-sweep/compounds.ts`）的 ¹H 與 IR 表格當作「理想圖譜」放回去，分別在**填分子式**與**不填分子式**兩種情況下看該化合物排第幾，與記錄（`tests/compound-sweep/baseline.json`）比較。補足 `docs/RANK_REGRESSION.md` 的 115 個合成樣本（那些是舊樣本，這一批是常見化合物）。

這不在 `pnpm test`（預設 vitest）裡；檔案是 `tests/compound-sweep/sweep.regression.ts`，設定檔 `vitest.compound-sweep.config.ts`。

## 執行方式

```
pnpm test:compound-sweep
```

- 約 6 分鐘（本機實測 367 秒）。只用步數預算，結果確定性，不看時鐘。
- 結果：`Test Files 1 passed (1)`、`Tests 52 passed (52)`；最後印一行摘要，例如 `compound sweep (52): formula typed top1 41 top5 41; no formula top1 26 top5 26`（v1.4.6 的值）。
- 想把這次測得的名次寫成檔案（例如更新基準前先看）：設環境變數 `COMPOUND_SWEEP_OUT=<檔案路徑>`。

## 規則

- **名次只能進步，不能退步。** 任何一種化合物的名次比 `baseline.json` 差（含「找到」變「找不到」），測試就失敗。
- 名次進步時測試也通過，但基準沒更新；要把進步記進基準，見下。
- **更新 `baseline.json` 要規劃者同意**：先跑掃描，把每一種變動（舊名次 → 新名次）列進該版報告，規劃者確認後才改基準。不要為了讓測試通過而更新基準。

## 這個測試的意義與限制

- 這是**理想圖譜的上限測試**：圖譜由程式自己的預測模型產生，沒有雜訊、位移誤差、溶劑峰或積分誤差。
- **不代表真實圖譜的準確率。** 真實圖譜只會更差；這個測試只用來確認改動沒有把原本找得到的化合物弄丟。
