# SpecReader 1.4.4 第 2 站報告：圖片自動判別、繪圖框偵測、自動座標校正

分支 `ui-auto`（接在第 1 站 `317d67c` 之後）。沒有 push、沒有開 PR、版本號仍是 1.4.3。所有測試圖都由程式合成，沒有讀或用 `benchmark\` 或任何真實圖譜；沒有動 Gemini 路徑。

## 1. 結果摘要

| 項目 | 結果 |
|---|---|
| 乾淨案例（16 個） | **16／16** 自動校正成功、類型正確、每個刻度誤差都在門檻內 |
| 降級案例（12 個） | 7 個給出校正（全在門檻內）、2 個「不確定」、2 個放棄、1 個 ¹³C 低解析加雜訊給出校正（在門檻內）；**沒有任何一個判錯類型** |
| 單張圖最長時間 | 683 ms（在 5 秒內，沒有超過 5 秒的圖） |
| 單元測試 | 新增 `tests/imageAuto/*` 與 `tests/ui/calibrationStatus.test.ts` 擴充；規格指定的既有測試加新測試共 23 檔 624 個全過 |
| typecheck | 通過 |
| `check-testids` | baseline 65、現在 114、**missing 0**（新增 49 個含萬用字元的 id） |
| build | 通過 |
| E2E | 39／39 通過（過程與調整見第 7 節） |

## 2. 變更檔案

### 引擎檔（逐一說明為什麼不影響分析）

| 檔案 | 改了什麼 | 為什麼不影響分析 |
|---|---|---|
| `src/types/spectrum.ts` | `ImageSpectrumCalibration.source` 增加字面值 `"AUTO_AXIS_OCR"`；新增可選欄位 `autoCalibration`（刻度數、最大誤差、單位、模式） | 只加型別。沒有任何程式碼會對「沒有此欄位」的物件改變行為 |
| `src/engines/spectrumParser.ts` | (a) `isSpectrumCalibrated` 增加一行：來源是 `AUTO_AXIS_OCR` 且沒有 `calibrationFailed` 時回傳 true；(b) `calibrateImageFromPiecewise` 增加可選參數 `auto`，有它才寫入來源 `AUTO_AXIS_OCR`、信心 0.8 與 `autoCalibration`，沒有時寫入的內容與之前逐欄相同（`USER_CORRECTED`、0.98）。`isUserCalibratedSource` 沒動 | 數值檔路徑完全沒碰。圖片路徑：沒有自動校正就不會出現新來源，行為不變。`tests/imageAuto/autoCalibrationEngine.test.ts` 有一項專門驗證「不帶 auto 時輸出不變」 |
| `src/engines/workbenchOrchestrator.ts` | 新增靜態方法 `applyAutoAxisCalibration`（不改任何既有方法）。它呼叫上面帶 `auto` 的分段校正，且**不**設定 `isTwoPointCalibrated`（與 `applyPiecewiseCalibration` 不同） | 純新增。來源不在使用者來源清單內，所以 `isUserCalibratedSource`＝false、`irCalibrationTrusted`＝false（它與 `prepareIR` 用明列的使用者來源清單判斷，我沒有改它們）。因此 IR 圖片自動校正後，分析輸入仍只有頁面標記，不會產生連續曲線。有單元測試驗證 |

沒有改：`irSignalProcessing.ts`、評分、搜尋、門檻、`axisCalibration.ts`（只被呼叫）、數值檔解析。

### 純函式模組（新）`src/engines/imageAuto/`
`types.ts`、`ink.ts`、`plotFrame.ts`（上下左右框線，重用既有「底邊偵測」想法）、`ticks.ts`、`labels.ts`（OCR 注入、8 px 對齊規則）、`calibrate.ts`（IR 分段／¹H、¹³C 最小平方）、`classify.ts`、`hints.ts`（溶劑與頻率）、`preprocess.ts`、`pipeline.ts`、`index.ts`；`tesseractOcr.ts` 只在瀏覽器以動態 import 載入。

### 介面與其他
- 新：`src/ui/autoCalibration.ts`、`src/components/BulkUploadZone.tsx`、`src/components/AutoCalibrationPanel.tsx`
- 改：`src/App.tsx`（批次上傳、背景自動校正、確認校正、框線重跑、檔名預填、頻率下拉顯示目前值、A／B／C 徽章色）、`src/components/SpectrumViewer.tsx`（框線四角把手、AUTO 標籤）、`src/components/PiecewiseCalibrationControls.tsx`（C／D／E 徽章色）、`src/ui/calibrationStatus.ts`（新種類 `AUTO`）、`src/ui/dataCheck.ts`（AUTO 的後果文字）、`src/index.css`（`sr-calib-chip-a…e`）
- 依賴與授權：`package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`scripts/prepare-assets.mjs`、`.gitignore`、`.gitattributes`、`THIRD_PARTY_NOTICES.md`、`docs/licenses/Tesseract-OCR.txt`、`third_party/tessdata_fast/`
- 測試：`tests/imageAuto/*`、`tests/helpers/synthSpectrumImage.ts`、`tests/integration/*`、`playwright.integration.config.ts`、`tests/ui/calibrationStatus.test.ts`（擴充）
- 截圖：`notes/ui_auto/station2/`（4 張，1440×1000，合成資料）

## 3. 新依賴

| 項目 | 版本 | 授權 | 大小 |
|---|---|---|---|
| tesseract.js（程式） | 7.0.0 | Apache-2.0 | 主執行緒部分是獨立延遲載入的小檔（約 17 KB）；只在上傳圖片時載入 |
| tesseract.js-core（wasm，間接依賴） | 7.0.0 | Apache-2.0 | 三種建置各約 3.9 MB（relaxedsimd 3,905,767／simd 3,899,472／基本 3,896,484 B），瀏覽器依支援度只取一個 |
| worker.min.js | 同上 | Apache-2.0 | 111,307 B |
| eng.traineddata（tessdata_fast，英文） | 官方未修改，SHA-256 `7d4322bd…70b2` | Apache-2.0 | 4,113,088 B |
| 授權文字 | — | — | `public/tesseract/LICENSE.txt` 12,604 B |

- `public/tesseract/` 約 11.9 MB（三種 core 都放；`.gitignore` 排除，由 `prepare-assets` 產生）。**第一次用的實際下載量 ≈ 8.1 MB**（worker＋一個 core＋語言檔）。
- 執行時沒有任何外部 CDN。`corePath`、`workerPath`、`langPath` 都指向本站 `tesseract/`。
- 授權與來源已寫入 `THIRD_PARTY_NOTICES.md` 與 `docs/licenses/Tesseract-OCR.txt`，並併入 `dist/THIRD_PARTY_NOTICES.txt`。
- 白名單：數字、小數點、負號、cm／ppm／m／z／wavenumber 等字母；只辨識座標軸區域，不辨識整張圖。

### 時間（本機，Chromium，本機伺服器）
- 第一次載入（下載＋wasm 編譯＋語言檔）：整合測試 144 ms；在真實 App 一次拖入 2～3 張圖（冷的 worker，包含辨識）全部完成約 1.1 秒。注意是本機網路，真實網路會是下載 ≈ 8.1 MB 的時間。
- 每張圖（worker 已暖）：框線＋刻度 ≤ 約 25 ms；OCR 31～671 ms；整體 33～683 ms。**沒有任何圖超過 5 秒。**

## 4. 整合測試逐案表（Playwright／Chromium，canvas 繪製，真實 tesseract.js）

`npx playwright test -c playwright.integration.config.ts`（28 個案例；每案各自判定，不看總和）。「檢查誤差」是程式自己的檢查（去掉一點再檢查）最大值；「真值誤差」是對照畫圖時的真實刻度位置、所有刻度中的最大值。

| 類別 | 案例 | 類型 | 結果 | 讀到／畫出刻度 | 檢查誤差 | 真值誤差（門檻） | 時間 ms |
|---|---|---|---|---|---|---|---|
| 乾淨 | IR 2:1 1450×640 sans13 | IR | 成功 | 8/8 | 0.119 | 0.310（5） | 214（含第一次載入） |
| 乾淨 | IR 2:1 800×400 sans11 | IR | 成功 | 8/8 | 0.679 | 0.561（5） | 138 |
| 乾淨 | IR 等距 1450×640 serif12 | IR | 成功 | 8/8 | 0.247 | 0.167（5） | 189 |
| 乾淨 | IR 等距 800×400 sans10 | IR | 成功 | 8/8 | 0.494 | 0.254（5） | 125 |
| 乾淨 | IR 2:1 1450×640 serif14 | IR | 成功 | 8/8 | 0.119 | 0.310（5） | 130 |
| 乾淨 | IR 2:1 1100×520 sans10 | IR | 成功 | 8/8 | 0.519 | 0.219（5） | 170 |
| 乾淨 | IR 2:1 1450×640 serif10 | IR | 成功 | 8/8 | 0.125 | 0.310（5） | 203 |
| 乾淨 | ¹H 0–12 1200×600 sans12 | ¹H | 成功 | 12/13 | 0.000 | 0.000（0.02） | 135 |
| 乾淨 | ¹H 0–10 1000×500 serif12 | ¹H | 成功 | 11/11 | 0.000 | 0.000（0.02） | 108 |
| 乾淨 | ¹H −1–14 1200×560 sans11 | ¹H | 成功 | 14/16 | 0.001 | 0.000（0.02） | 122 |
| 乾淨 | ¹H 0–12 800×420 sans10 | ¹H | 成功 | 11/13 | 0.001 | 0.000（0.02） | 110 |
| 乾淨 | ¹H 0–10 1400×600 serif14 | ¹H | 成功 | 11/11 | 0.000 | 0.000（0.02） | 116 |
| 乾淨 | ¹³C 0–220 1200×560 sans12 | ¹³C | 成功 | 12/12 | 0.011 | 0.011（0.3） | 148 |
| 乾淨 | ¹³C 0–220 1000×500 serif12 | ¹³C | 成功 | 12/12 | 0.013 | 0.013（0.3） | 116 |
| 乾淨 | ¹³C 0–220 800×420 sans10 | ¹³C | 成功 | 12/12 | 0.023 | 0.003（0.3） | 153 |
| 乾淨 | ¹³C 0–200 1400×600 sans14 | ¹³C | 成功 | 11/11 | 0.009 | 0.000（0.3） | 144 |
| 降級 | IR 360×220 | IR | 成功 | 8/8 | 1.476 | 0.625 | 102 |
| 降級 | IR 1450×640 雜訊 25 | IR | 成功 | 8/8 | 0.433 | 0.397 | 170 |
| 降級 | IR 1450×640 模糊 1.2 | IR | 成功 | 8/8 | 1.509 | 1.148 | 683 |
| 降級 | ¹H 360×220 | ¹H | 成功 | 12/13 | 0.001 | 0.000 | 111 |
| 降級 | ¹H 1200×600 雜訊 25 | ¹H | 成功 | 14/13（1 個多讀的雜訊被剔除） | 0.005 | 0.005 | 478 |
| 降級 | ¹³C 1200×560 模糊 1.2 | ¹³C | 成功 | 11/12 | 0.030 | 0.012 | 193 |
| 降級 | ¹³C 360×220 | ¹³C | 成功 | 11/12 | 0.044 | 0.052 | 106 |
| 降級 | ¹³C 360×220 雜訊 30 | ¹³C | 成功 | 8/12 | 0.093 | 0.084 | 192 |
| 降級 | IR 800×400 雜訊 40＋模糊 0.8 | IR | **不確定**（沒給校正） | 0/8 | — | — | 363 |
| 降級 | ¹H 1000×500 模糊 2 | ¹H | **不確定**（沒給校正） | 1/11 | — | — | 527 |
| 降級 | IR 360×220 模糊 1 | IR | **放棄**（可用刻度太少） | 0/8 | — | — | 33 |
| 降級 | ¹H 360×220 雜訊 25＋模糊 0.8 | ¹H | **放棄**（可用刻度太少） | 0/13 | — | — | 181 |

結論：乾淨案例全部達標，不需要「停下回報」；降級案例給出的校正都在門檻內，沒有判錯類型。

## 5. 介面行為與驗證（用真實 App、合成圖）

- 批次上傳區（`bulk-upload`）：點擊（臨時建立、不在 DOM 的 input）或拖放，可多檔。頁面上 `input[type=file]` 仍是 6 個、順序不變（腳本驗證，前後都是 6）。
- 檔名與圖上座標軸文字決定位置；不確定時出現一排按鈕（6 個位置）；位置已有檔案時問「取代／保留原檔」。數值檔（csv）只靠檔名判斷。
- 影像上傳（批次或六個位置任一個）後在背景自動校正。成功：位置標籤、資料檢查（`calibrationStatus` kind `AUTO`）、第 2 頁都顯示琥珀色「自動校正（讀到 N 個刻度，最大誤差 X），請確認」。已存在的標記立刻換成物理座標（實測：上傳後立刻標記一點，自動校正完成後該點顯示 2691.2 cm⁻¹）。
- 第 2 頁：「確認校正」改走既有使用者路徑（IR 走分段，¹H／¹³C 走兩點），來源變成使用者校正，標籤變 `已校正 ✓（分段）`（實測）。失敗時顯示原因，並把已對到刻度線的可信刻度填入 A–E（不套用）。
- 框線：拖曳圖上四角 → `WorkbenchOrchestrator.updatePlotBoundaries` → 重跑自動校正（實測框線位置改變並重跑，誤差改成 1 cm⁻¹ 仍在門檻內）。
- 徽章色：A–E 徽章使用 `--sr-calib-a…e`，paper 主題下就是 #2E4A6E／#8C3F1A／#355E32／#7A4E00／#5B3E73，與圖上的點一致。
- 檔名預填：`xxx_1HNMR_DMSO_400MHz.png` 讀到溶劑 DMSO-d6 與 400 MHz（實測）；`sample_1HNMR_CDCl3.csv` 讀到 CDCl₃。

截圖：`01-bulk-upload-two-images.png`、`02-page2-auto-calibration-success.png`、`03-page2-auto-calibration-failed.png`、`04-bulk-modality-picker.png`。

## 6. 既有檢查

| 指令 | 結果 |
|---|---|
| `vitest run --maxWorkers=4`（`tests/irPiecewiseUi`、`irPiecewiseCalibration`、`irRecalibrationPeaks`、`v12/v132AutoMarks`、`tests/ui`（含 calibrationStatus／dataCheck／paperContrast）、`tests/imageAuto`） | 23 檔、624 個全過 |
| `tsc --noEmit` | 通過 |
| `node scripts/check-testids.mjs` | missing 0 |
| `pnpm build` | 通過 |
| `npx playwright test` | 39 passed |

**沒有跑全部 vitest**（第 1 站也是只跑指定範圍）；我試過全部一起跑，十分鐘以上沒結束，就停掉改跑規格指定的範圍。

## 7. E2E 過程（請規劃者知道）

E2E 我實際跑了三次（規格是「跑一次」）：
1. 第 1 次：`ir-original-baseline.spec.ts` 失敗，期待校正點 A 的像素 X 預設是 `120`，得到 `98.5`。原因是**本站動到它比對的東西**：該測試的圖只有「4000」「400」兩個端點標籤，沒有刻度線；我的「失敗時預填」把這兩個標籤的文字中心（98.5）填進了 A。我沒有改測試，而是改程式：失敗預填只用「已對到刻度線」的刻度（文字中心的位置太不精確，本來就不適合當校正點）。改後這個測試單獨跑 5 次全過。
2. 第 2 次（全部）：同一個測試在全部一起跑時失敗一次（拖曳基線點後 `data-y` 沒變），單獨跑 4 次都過。我判斷是第 2 頁的「自動校正」面板原本放在左欄圖的上方，OCR 結束時面板高度改變，讓圖往下移，剛好發生在測試用固定座標拖曳的當下。**這也是本站新增的版面變動**，所以把面板移到右欄最上方，左欄圖的位置不會因它而移動。
3. 第 3 次（全部）：39 passed。

沒有修改任何既有測試、`data-testid`、E2E 比對的文字。

## 8. 需要規劃者判斷的事項

1. **「校正框線」按鈕**：先檢查過，它只切換「顯示／隱藏虛線框」（`showCalibrationGuides`），沒有任何編輯功能。所以我沒有重用它的邏輯，而是在顯示虛線框時加上四個角把手（`plot-frame-handle-tl/tr/bl/br`），按鈕本身沒改。
2. **IR 自動校正的信任**：AUTO 讓 `isSpectrumCalibrated` 成立，標記轉成物理座標；`isUserCalibratedSource`、`irCalibrationTrusted` 為 false。因此這些標記會以「已有物理座標」進入分析（與一般預設校正的圖片相同），但依賴使用者校正的規則（連續曲線、自動尋峰、缺帶判斷）不會啟動。若希望 AUTO 的標記在「確認」前不進分析，需另外決定（這會動到 `isCalibrated` 的語意，本站沒做）。
3. **「確認校正」對 ¹H／¹³C**：規格寫「線性對應函式」。我用兩個落在擬合直線上的點呼叫既有 `applyTwoPointCalibration`，數學上與最小平方直線完全相同，來源變成 `USER_CALIBRATED`（兩點）。
4. **使用者已校正後不再覆蓋**：背景自動校正遇到使用者校正會停下並標示「已由你校正，沒有覆蓋」；面板的「重新自動校正」按鈕是明確動作，按了會取代使用者校正。
5. **框線拖曳後自動重跑**：若這張圖已是使用者校正，重跑結果不套用（同上）。重跑失敗時保留上一次的自動校正（它是像素座標，仍然有效），並說明原因。
6. **IR 逐點檢查**：2000 cm⁻¹ 刻度免做「拿掉它再由鄰近刻度預測」的檢查（比例在此改變，鄰近刻度本來就預測不了它）；它仍可能因整體不一致被剔除。要找讀錯的刻度，我用「拿掉後剩下的刻度最一致的那一個」而不是「單點檢查誤差最大的那一個」，因為一個錯誤的基準點會拉歪外插的兩端，造成連鎖誤判。
7. **NMR 也做剔除**：規格只明寫 IR 的剔除，我對 ¹H／¹³C 用同樣步驟（規格「條件同上」）。
8. **ppm 判斷**：最大刻度超過 240 時不判定（規格寫 ≥150 為 ¹³C，沒有上限；加上限避免把 400–4000 的刻度誤判）。
9. **框線偵測**：底邊沿用既有規則（暗像素最多的列），但有並列時取最下面那一列（NMR 曲線基線與座標軸一樣長）。框內刻度（刻度線向內）時，貼在框線上的兩端刻度偵測不到，那兩個標籤改用文字中心。
10. **OCR 設定**：用 PSM 6（單一文字區塊）；PSM 11 會漏掉單一數字標籤。放大倍率依文字高度決定（2–6 倍）。
11. **批次上傳不確定時的按鈕**：列出六個位置（含 MS/MS 與 ToF-SIMS）；程式自己判斷只會得到 IR、¹H、¹³C、MS。
12. **單張圖片超過 1200 萬像素**不做自動判讀（顯示原因，仍可手動校正）。
13. **頻率下拉選單**：加入目前值（例如檔名讀到的 90），否則下拉選單會顯示成別的數字。
14. **全部 vitest** 沒有跑完整套（見第 6 節）。
15. **使用者中途貼錯的一則訊息**（右邊被切掉）已依使用者說明忽略；我曾暫時改過標題列，已還原，沒有進入提交。
