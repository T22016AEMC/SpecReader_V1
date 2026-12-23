# 發佈前名次回歸（rank regression）

目的：改了搜尋、評分、解析、枚舉或門檻之後，確認 115 個合成樣本的**目標名次、第 1 名、候選數**沒有被意外改變。
這不是日常測試：它**不在** `pnpm test`（預設 vitest）裡。

## 指令

```
pnpm test:rank-regression
```

- 設定檔：`vitest.rank-regression.config.ts`；測試在 `tests/rank-regression/*.regression.ts`（副檔名不是 `.test.ts`，所以預設 `vitest.config.ts` 的 include 抓不到）。
- 樣本清單與比對欄位：`tests/rank-regression/jobs.ts`；基準資料夾由其中的 `BASELINE_DIR` 指定（現在：`tests/goldens/default-51b4122/`；v1.4.5 起非對映異位旗標預設關，開啟版本用 `V145_DT=1` 跑）。
- 樣本來源：和 `tests/goldens/{v123,v130,v131,v132,v132.scenarios}.baseline.json` 同一批（34＋14＋12＋43＋8 個）加 4 個 BPA 樣本（`tests/helpers/v143Bpa.ts`），共 115 個，**以預設設定**（沒動任何旗標）量測；只用步數預算（`SHAPE_BUDGET`），結果是確定性的，不看時鐘。
- 比對三件事：目標名次（`targetRank`）、第 1 名（`top5[0]`／`top[0]`；8 個「帶質量情境」樣本記的是分子式假說，第 1 名＝第 1 個分子式、候選數＝假說數）、候選數（`ranked`）。

## 什麼時候要跑

- **要跑**：改了 `src/engines/` 底下任何會影響候選或排名的程式（搜尋、枚舉、原子清單、規劃、分子式選擇、評分、預測器、結構解析與驗證、旗標預設值、位移類別或門檻常數），**合併或發佈之前**必跑。
- **不用跑**：只改 UI（`src/components/` 的外觀）、文件、打包、與 `src/engines/` 無關的測試。
- 拿不準就跑：它比找出「為什麼某個樣本的名次變了」便宜得多。

## 要跑多久

| 環境 | 時間 |
|---|---|
| 本機（14 核心，`--maxWorkers=8`，指令預設值） | 約 4.5 分鐘（實測 266.9 秒；pnpm 起算約 4 分 42 秒） |
| 8 個分片的測試時間總和 | 約 31 分鐘 CPU（單 worker 約 35 分鐘） |

核心數少時，把指令裡的 `--maxWorkers=8` 改小（`pnpm exec vitest run -c vitest.rank-regression.config.ts --maxWorkers=4`）；結果不變，只有時間變。**不要調 `testTimeout`**（設定檔已設為 30 分鐘，只有單一樣本才會用到）。

## 預期結果

- 結果：`Test Files 9 passed (9)`、`Tests 116 passed (116)`（115 個樣本＋1 個「基準與樣本清單一一對應」的檢查）。
- 通過＝115 個樣本的名次、第 1 名、候選數與基準完全相同。基準檔裡其他欄位（步數、前 5 名清單、分數）不是通過條件，但可以用下面的 `diff` 指令看出來。

## 預期結果有變時怎麼處理

先分清楚兩種情形：

1. **不是故意的**：這是回歸。找出哪個變更造成，修掉；不要重產基準。
   - 看哪些樣本變了：
     ```
     $env:RANK_REGRESSION_OUT = "<資料夾>"      # PowerShell；bash 用 export
     pnpm test:rank-regression
     node scripts/rank-regression.mjs diff <資料夾>
     ```
     `diff` 會列出每個與基準不同的樣本：名次、候選數、第 1 名是否變了、步數、或只有其他欄位不同（`other-fields`）。
2. **故意改變行為**（修正、新規則、校準等）：
   1. 跑上面的 `diff`，把**每一個**變動的樣本（名次由 → 到、候選數、第 1 名是否變、步數）列進該版的報告；變差的要逐一寫原因。
   2. 規劃者確認這些變動可接受。
   3. 重產基準：
      ```
      node scripts/rank-regression.mjs build <資料夾> default-<新commit的前7碼> <新commit的前7碼>
      ```
      這會寫出 `tests/goldens/default-<sha>/*.baseline.default.json`（格式與舊基準相同）。
   4. 把 `tests/rank-regression/jobs.ts` 的 `BASELINE_DIR` 改成新資料夾名；新資料夾補一份 `README.md`（說明對應哪個 commit、為什麼重產、與舊基準的差異摘要）。**舊基準資料夾保留**，不要刪（歷史對照用）。
   5. 再跑一次 `pnpm test:rank-regression`，確認全過。
- 重產基準與造成變動的程式修改要**在同一個提交系列裡**，提交訊息寫清楚。

## 它不涵蓋什麼

- 不含 `tests/goldens/*.baseline.json` 的舊「旗標關閉」golden（那些仍在預設的 `pnpm test` 裡，釘的是舊版行為）。
- 不含反例組、圖片 IR 版、真實譜圖；只有上面 115 個合成樣本。
- 步數預算以外的時間因素（牆鐘）不影響結果；若某次結果有差異，不是因為機器快慢。
