# 介面改版＋自動辨識圖譜：現況事實盤點（FACT_REPORT）

- 盤點基準：分支 `ui-auto`（從 `v1.4.3` 開出），commit `c303f49`，`package.json` 版本 1.4.3。
- 性質：只列讀程式、讀測試得到的事實；沒有設計方案、沒有選擇、沒有改任何程式碼。
- 標記慣例：每項事實後面附 `檔案:行號`（路徑相對於專案根目錄）。「**推測**」＝讀程式推得、沒有執行驗證；「**未查到**」＝搜過、沒找到。
- 沒有讀、沒有使用 `SpecReader\benchmark\` 的任何檔案，也沒有使用任何使用者真實圖譜。引用的測試與 fixture 都是倉庫內的合成資料（`tests/irAxisFixture.ts` 等）。
- 專案沒有 `.codegraph/`，全程用 Grep／Read。
- 沒有啟動 App、沒有跑測試、沒有安裝任何東西。「E2E 在做什麼」皆讀 spec 原始碼所得。

---

## 0. 一頁摘要

**架構**
1. 整個介面是單一元件 `src/App.tsx`（167,906 B／3,236 行）。五個頂層模式（Mode A、Mode B、專案資訊、歷史、設定）用 `primaryMode` 狀態切換（`App.tsx:78-83, 191`）。沒有路由。
2. 使用者主流程在 Mode A：三頁式（第 1 頁訊號標記 → 第 2 頁座標校正 → 第 3 頁化學判讀）。啟動即在第 1 頁（`App.tsx:192-194`）。第 3 頁有 5 個結果分頁（`ui/ResultView.tsx:11-17`）。
3. 狀態全在 React state 記憶體內，沒有任何持久化（`localStorage` 等在 `src` 內未查到，唯一命中是 `experimentFlags.ts:13` 的註解）。

**圖譜種類怎麼判別：沒有自動判別**
4. 使用者是用「點哪一個上傳槽」決定這張檔案是 IR、¹H、¹³C、MS、MS/MS 或 ToF-SIMS（六個固定槽，`App.tsx:1871-1954`）。`handleFileUpload(mod, file)` 把 `mod` 原樣傳給解析器（`App.tsx:1030-1064`）。
5. 檔名、圖片內容、座標軸文字都沒有被用來判別模態。圖片 vs. 數值檔只用副檔名與 MIME 判斷（`spectrumParser.ts:3721-3724`）。**未查到** OCR 或任何圖片內容分類。

**現有自動功能**
6. 自動尋峰存在，但三條路徑各自獨立：
   - 數值檔（CSV／XLSX／JCAMP）：上傳時用 `detectPeaksFromSeries`（IR 用 `processIRSeries`）（`spectrumParser.ts:475-635`；`irSignalProcessing.ts:81-125`）。
   - IR 圖片：上傳時**只描出像素曲線，不出任何峰**；要使用者先校正，再按第 1 頁「自動尋峰」才出峰（`spectrumParser.ts:2501-2505, 2046-2048, 3577-3585`；`App.tsx:1096-1099`）。
   - ¹H／¹³C／MS 圖片：上傳時先打 `/api/digitize-spectrum`（需要伺服器有 `GEMINI_API_KEY`，否則 503），失敗再用本地 Canvas 掃描加 `detectPeaksFromSeries`，最多 18 個峰（`spectrumParser.ts:2506-2799`；`server.ts:240-259`）。
7. 自動／半自動座標校正：**只有「繪圖框偵測」與「預設座標軸範圍假設」**，沒有自動讀刻度、沒有自動挑校正點。繪圖框以底邊暗像素列偵測（`spectrumParser.ts:1459-1525`）；非 IR 圖片再把預設範圍（¹H 0–12、¹³C 0–220、MS 30–300）線性鋪在偵測到的框上，標記來源 `AI_DETECTED`（`spectrumParser.ts:177-188, 1527-1586, 2491-2499`）。IR 圖片不套用（來源 `DEFAULT_FALLBACK`，且標記不轉成物理座標，`App.tsx:1121-1129`）。
8. 多重性（multiplicity）、積分（integral）、J 值：**沒有任何一條路徑從曲線／圖片自動算出**。它們只來自使用者手動輸入或數值檔的第 3–5 欄（`spectrumParser.ts:855-885, 1181-1182`；`App.tsx:1130-1137`；`ui/PeakObservationTable.tsx`）。

**IR 座標校正資料流**
9. 輸入：第 2 頁 A–E 五個校正點，以點圖或手填（像素 X/Y、物理波數）（`App.tsx:269-301, 2458-2522, 2593-2870`）。→ 套用時走 `handleApplyCalibration`（`App.tsx:1369-1466`）→ `WorkbenchOrchestrator.applyPiecewiseCalibration`（`workbenchOrchestrator.ts:805`）→ `SpectrumParser.calibrateImageFromPiecewise`（`spectrumParser.ts:1763-1815`）→ `buildPiecewiseAxis`（`axisCalibration.ts:57-80`）。
10. 斷點 2000 cm⁻¹ 是**選用預設** `IR_SCALE_BREAK_2000`（2000 以下每 cm⁻¹ 的像素數為 2000 以上的 2 倍），要使用者勾選才用（`axisCalibrationConfig.ts:36-55`；`App.tsx:305, 1383`）。預設值來自「一位使用者的三個實測點」的註解（`axisCalibrationConfig.ts:36-39`）。
11. 存放：校正物件 `imageCalibration`（含 `piecewiseKnots`、`calibrationMode:'PIECEWISE'`、`source:'USER_CORRECTED'`）寫在 `spectra.IR` 內（`spectrumParser.ts:1792-1813`；`App.tsx:351-384`）。

**已註明的限制**
12. 「校正後要按自動尋峰才出峰」：屬實，原始碼與測試都明寫（見 §4.6）。
13. 「標記偏離峰頂 12 cm⁻¹ 失敗」：**未查到**這個數字的明文限制。查到的相近機制見 §4.6（偏離峰頂的標記不給 FWHM、強 C=O 判定對偏離 4 cm⁻¹ 的標記敏感）。

**依賴與樣式**
14. 沒有安裝任何專用影像處理套件（無 sharp／pngjs／opencv／tesseract 等）；影像處理全靠瀏覽器 Canvas `getImageData`（`spectrumParser.ts:2473-2479`）。詳見 §6。
15. 樣式：Tailwind v4 工具類別直接寫在 JSX，樣式檔只有 `index.css`（141 行）與自動產生的 `theme-light.css`（240 行）。UI 以「深色類別」撰寫，再靠 `html[data-theme="light"]` 重新定義色彩變數整站變淺色（`index.html:2`；`scripts/gen-light-theme.mjs:1-4`）。tsx 內 Tailwind 色彩類別約 1,174 處（`App.tsx` 401）、寫死 hex 41 處。詳見 §7。
16. 依賴 DOM 的測試：E2E 16 個檔案（15 個 spec＋1 個 helper）、`data-testid` 靜態／樣板 97 個，另有 14 個經 `testId` prop 傳入的動態 id；另有 3 個 vitest 單元測試用 `renderToStaticMarkup` 讀 DOM。E2E 大量依賴「六個 `input[type=file]` 的 DOM 順序」與繁中按鈕文字。詳見 §8。

---

## 1. 操作流程（從上傳圖譜到看到結果）

### 1.0 共通的頁面骨架
- 頂部標題列：五個模式按鈕（`App.tsx:1504-1594`）。預設 `MODE_A`（`App.tsx:191`）。
- Mode A 才有的步驟列：「第 1 頁 訊號標記／第 2 頁 座標校正／第 3 頁 化學判讀與結構推論」三顆按鈕可隨時任意跳頁（`App.tsx:1599-1671`）。跳頁**沒有任何阻擋**：第 2 頁的提示明寫「提醒只是提示，不阻止前往第 3 頁」（`App.tsx:2246`）。
- Mode A 每一頁頂端都有一條「輸入證據中心」：分子式輸入、備註輸入、「重置空白未知物」按鈕（`App.tsx:1753-1827`）。
- 第 3 頁固定區：資料檢查列＋「開始分析」＋5 個分頁標籤（`App.tsx:1707-1741`）。
- 分析**不會**自動跑，要按「開始分析」（`ui/ResultView.tsx:107-110`；`App.tsx:643-650`）。
- 開始分析時結果分頁自動切到「預測結構」，完成後切回「圖譜官能基」；取消則停在「預測結構」（`App.tsx:645, 647`）。
- 5 個結果分頁：圖譜官能基／預測結構／分子式與搜尋／輸入與校正／診斷（`ui/ResultView.tsx:11-17`；面板內容 `App.tsx:3040-3095`）。
- 六個上傳槽順序固定：IR、¹H、¹³C、MS、MS/MS、ToF-SIMS（`App.tsx:108-185, 1872`）。每槽一個隱藏 `input[type=file]`，`accept=".csv,.txt,.jdx,.dx,.jcamp,.xls,.xlsx,.png,.jpg,.jpeg,.webp"`（`App.tsx:1931-1938`）。檔案上限 12 MB（`spectrumParser.ts:3720`）。

### 1.1 影像 IR（最短路徑，使用預設設定）
| # | 頁面 | 使用者動作 | 出處 |
|---|---|---|---|
| 1 | 第 1 頁（啟動頁） | 點 IR 槽的「＋加入」→ 選 PNG／JPG／WEBP | `App.tsx:1925-1939` |
| 2 | 第 1 頁 | （系統自動）描出像素曲線；**不出任何峰**；x 座標仍是預設假設，不轉成物理座標 | `spectrumParser.ts:2501-2505`；`App.tsx:1121-1129` |
| 3 | 第 1 頁 | 在原圖上逐一點峰谷（每個峰 1 次點擊）。標記模式預設開啟。標記只存像素位置（`x = pixelX`，`isCalibrated=false`） | `App.tsx:239, 1113-1162`；`SpectrumViewer.tsx:625-668` |
| 4 | 第 1→2 頁 | 按「下一步：前往第 2 頁座標校正」（**切頁 1**） | `App.tsx:1858-1865` |
| 5 | 第 2 頁 | 兩點校正：點圖設 A、手填 A 的物理波數、點圖設 B、手填 B 的物理波數（輸入框預設值為圖框左右緣＋4000／400，要自己改；`nextCalibTarget` 預設 "A"） | `App.tsx:306-308, 397-420, 2458-2504, 2621-2723` |
| 5′ | 第 2 頁 | 分段校正（IR 建議）：按「分段（五點）校正」展開 → 依序點 A、B、C、D、E 並各填波數 → 可勾「IR 座標軸在 2000 cm⁻¹ 處換比例（2:1）」 | `App.tsx:2548-2590, 2487-2521`；`components/PiecewiseCalibrationControls.tsx:12, 43` |
| 6 | 第 2 頁 | 按「套用…校正並轉換 N 個標記訊號」。成功後標記由像素轉為物理波數 | `App.tsx:2901-2913, 1369-1466` |
| 6′ | 第 2 頁 | （選用）IR 五點基線面板：拖黃色五點、選吸收方向／Y 尺度、按「套用 IR 設定」。面板由 `SpectrumViewer` portal 渲染到第 2 頁右欄 | `App.tsx:2917`；`components/SpectrumViewer.tsx:284`；`components/IRCalibrationTools.tsx:26-45` |
| 7a | 第 2→3 頁 | 若手動標記已足夠：按「下一步：前往第 3 頁…」（**切頁 2**） | `App.tsx:2268-2275` |
| 7b | 第 2→1→3 頁 | 若要自動尋峰：按「返回第 1 頁修改訊號標記」（**切頁 2**）→ 按「自動尋峰」→ 按「直接前往第 3 頁檢視判讀結果」（**切頁 3**） | `App.tsx:2252-2259, 2074-2083, 1816-1825` |
| 8 | 第 3 頁 | 按「開始分析」；等結果 | `ui/ResultView.tsx:107-110` |

- 切頁次數：全手動標記 2 次（1→2→3）；用自動尋峰 3 次（1→2→1→3）。
- 若在第 1 頁取消勾選「上傳時啟用自動讀譜尋峰」（預設勾選，`App.tsx:329, 1849-1857`），IR 圖片走另一分支：**不描曲線**（沒有 `irPixelCurve`），之後「自動尋峰」與 IR 基線自動功能都無曲線可用（`spectrumParser.ts:3757-3821`；`irCalibrationTools` 提示文字見 `IRCalibrationTools.tsx:38`）。
- IR 圖片若尚未校正就按「自動尋峰」：顯示「IR 圖片尚未完成座標校正，無法自動尋峰；請先到第 2 頁校正，再按『自動尋峰』」（`App.tsx:1096-1099`）。**推測**：此訊息之前已呼叫 `SpectrumParser.reRunAutoPeakDetection`（`App.tsx:1094-1095`），而該函式在「IR 圖片未校正且已有手動標記」時會走 `recomputeImageSignalsWithCalibration`（`spectrumParser.ts:3586-3622`）；這條分支用預設校正重算標記，實際影響未執行驗證。

### 1.2 影像 ¹H NMR（最短路徑，使用預設設定）
| # | 頁面 | 使用者動作 | 出處 |
|---|---|---|---|
| 1 | 第 1 頁 | 點 ¹H 槽的「＋加入」→ 選圖片 | `App.tsx:1925-1939` |
| 2 | 第 1 頁 | （系統自動）嘗試 `/api/digitize-spectrum`（需伺服器金鑰，否則 503），失敗用本地 Canvas 掃描，最多 18 個建議峰；座標用預設 0–12 ppm 假設鋪在偵測到的繪圖框上 | `spectrumParser.ts:2506-2799, 2491-2499`；`server.ts:252-259` |
| 3 | 第 1 頁 | 檢視建議峰；視需要點圖增刪標記、選氘代溶劑與儀器頻率、在右欄逐列填多重性／積分／J | `App.tsx:1967-2015, 2064-2203`；`ui/PeakObservationTable.tsx:59-62` |
| 4 | 第 1→3 頁 | 按「直接前往第 3 頁檢視判讀結果」（**切頁 1**，不校正）；或走 1→2→3（**切頁 2**）校正 | `App.tsx:1816-1825` |
| 5 | 第 3 頁 | 按「開始分析」 | `ui/ResultView.tsx:107-110` |
- 狀態標籤：上傳後 ¹H 圖片顯示「⚠ 預設座標（未校正）」（`ui/calibrationStatus.ts:67-68, 81`），但 `SpectrumParser.isSpectrumCalibrated` 會判為已校正（來源 `AI_DETECTED` 且信心 ≥ 0.72，`spectrumParser.ts:153-175`），所以點圖標記直接得到物理位移而不是像素（`App.tsx:1121-1129`）。兩者並存（測試 `tests/e2e/spectrum-tags.spec.ts:34-37, 41` 釘住標籤文字）。
- 第 2 頁校正流程與 §1.1 步驟 5–6 相同（兩點／三點／分段；分段只在 IR 顯示，`App.tsx:2548`）。

### 1.3 CSV（數值檔）輸入
| # | 頁面 | 使用者動作 | 出處 |
|---|---|---|---|
| 1 | 第 1 頁 | 點對應槽的「＋加入」→ 選 CSV／TXT／JDX／XLSX | `App.tsx:1925-1939` |
| 2 | 第 1 頁 | （系統自動）解析欄位；預設會自動尋峰（見 §2.1） | `spectrumParser.ts:3850-3868` |
| 3 | 第 1 頁 | 檢視／編輯標記（點曲線新增、拖曳、填表） | `App.tsx:1189-1311`；`App.tsx:2050-2061` |
| 4 | 第 1→3 頁 | 按「直接前往第 3 頁檢視判讀結果」（**切頁 1**）。第 2 頁對數值檔只顯示藍色說明＋「略過圖片校正 → 直接進入第 3 頁判讀」按鈕，沒有校正表單 | `App.tsx:1816-1825, 2346-2380` |
| 5 | 第 3 頁 | 按「開始分析」 | `ui/ResultView.tsx:107-110` |
- IR 數值檔若要調基線：第 2 頁的檢視器仍會顯示 IR 五點基線面板（`App.tsx:2372-2380`）。
- 不勾「上傳時啟用自動讀譜尋峰」時，數值檔回傳 `peaks:[]`（有 ≥2 個點時），要使用者逐峰標記（`spectrumParser.ts:3859-3866`）。

### 1.4 其他頁面（不在上傳→結果主線上）
- Mode B：輸入結構（SMILES 等）→ 勾模態 → 按「執行反向光譜預測」，由 `StructureSpectrumValidationPage` 負責（`App.tsx:3104-3115, 671-692`；`components/StructureSpectrumValidationPage.tsx`）。
- 專案資訊：只有一句固定文字（`App.tsx:3120`）。
- 歷史：`historyRecords` 初始為空陣列，`setHistoryRecords` 在 `App.tsx` 內**未查到任何呼叫**（只有宣告 `App.tsx:333`），所以畫面永遠顯示「目前尚無歷史紀錄」（`App.tsx:3130-3133`）。其說明文字「上傳光譜…後將自動記錄於此」與程式行為不符。
- 設定：列出 `TheoreticalModelRegistry` 的模型（`App.tsx:3180-3219`）。
- 報告匯出：第 3 頁「診斷」分頁開 `ReportExportModal`（`App.tsx:3086, 3227-3231`）。

---

## 2. 現有自動功能

### 2.1 自動尋峰（三條路徑）

| 路徑 | 觸發條件 | 演算法與參數 | 輸出欄位 |
|---|---|---|---|
| **數值檔（CSV／TXT／XLSX／JCAMP）** | ① 上傳且勾選「上傳時啟用自動讀譜尋峰」（預設勾選）；② 第 1 頁按「自動尋峰」；③ 分析時 IR 會再算一次（見下） | 見 §2.1.1 | `SpectralPeak`：`id, x, y, prominence, width, shape, bandShape(IR), integration:null, multiplicity:null, jValues:[], detectionSource:'AUTO'`（`spectrumParser.ts:608-620`）；IR 另有 `fwhm, area, asymmetry, signalToNoise, localBaseline, isBroad, relativeArea`（`irSignalProcessing.ts:122-124`） |
| **IR 圖片** | 上傳時**不出峰**。要先完成使用者校正（來源為 `USER_CALIBRATED／USER_CORRECTED／USER_3PT_CALIBRATED`），再按第 1 頁「自動尋峰」 | 先用 `traceIRPixels` 描曲線（§2.1.2），校正後把曲線換成物理座標，丟進 `processIRSeries`（同數值 IR，§2.1.1） | 同 `processIRSeries` 的輸出，`id` 形如 `ir-auto-px<像素>`，帶 `pixelX/pixelY`（`spectrumParser.ts:2048-2054`） |
| **NMR／MS 圖片** | 上傳且勾選自動讀譜；第 1 頁「自動尋峰」對圖片只是重新合併既有自動標註與手動標註 | 先試 Gemini Vision（需金鑰），失敗用 Canvas 掃描（§2.1.3） | 圖片標註 `ImageSignalAnnotation`（`pixelX, pixelY, physicalX, physicalY, label, confidence 0.62–0.84, source:'AI'`）→ 轉成 `SpectralPeak`，`integration:null`，`multiplicity: 'm' 或 null`，`detectionSource:'AUTO_IMAGE_DETECTION' 或 'ESTIMATED_FROM_IMAGE'`（`spectrumParser.ts:2287-2372`） |

#### 2.1.1 數值曲線的尋峰
- 檔案怎麼變成峰（`parseNumericTable`，CSV／XLSX／JCAMP 走這裡）：
  - 資料列有第 3–5 欄（積分、多重性、J）或總點數 ≤ 12：**每一列都當作一個峰**，不尋峰（`spectrumParser.ts:855-923`，條件在 910-923）。
  - 其餘：IR 用 `processIRSeries`，其他用 `detectPeaksFromSeries`（`spectrumParser.ts:925`）。
  - JCAMP：IR 另用 `processIRSeries`（`spectrumParser.ts:1062-1067`）。
  - 純文字無表頭備援路徑（`parseTextSpectrum`）：點數 ≤ 25 且非 MS：每點當峰（保留相對強度 > 3.5 或有積分／多重性者）；MS 與較長者用 `detectPeaksFromSeries`（`spectrumParser.ts:1205-1224`）。
- `detectPeaksFromSeries`（`spectrumParser.ts:475-635`），預設 `prominenceThreshold = 14`（`spectrumParser.ts:478`）：
  - 若最大強度 ≤ 2.5 先正規化成 0–100（`:482-487`）。
  - MS：每個相對強度 ≥ 2% 的點都成峰，`isBasePeak = 相對強度 ≥ 99.5`；**程式碼只見強度過濾，未見局部極大判斷**（`:489-504`）。
  - 其餘模態：局部極大＋門檻。IR 的門檻 `adaptiveProminenceMin = max(4.5, min(threshold, noiseSigma×3.2+4.0))`，`noiseSigma = max(0.35, 相鄰差中位數/1.4826)`（`:526-536`）；局部基線視窗 `max(4, ⌊n×0.06⌋)`（`:538`）；局部突起 ≥ `門檻×0.75`（`:572-576`）。
  - IR 另有「拐點肩峰」判定（`:564-570`）。
  - 相鄰峰最小間距：IR 15、¹³C 0.8、¹H 0.06；太近時留較高者（`:598, 622-628`）。
  - 寬度以半高寬求（`:577-595`），IR 以寬度 >85 判 `BROAD`、>35 判 `MEDIUM_WIDTH`（`:600-606`）。
- `processIRSeries`（`irSignalProcessing.ts:81-125`，IR 數值檔、JCAMP、已校正 IR 圖片曲線共用）：
  - 吸收方向：使用者設定 > 強度尺度（穿透→向下、吸光度→向上）> 中位數推斷（`:86-88`；`inferIRDirection` 在 `irManualBaseline.ts:66-71`）。
  - 基線：預設自動（等距取樣時用 Whittaker 型不對稱基線，`lambda = min(1e11, max(1e4, (250/dx)^4))`，`p=0.001`，12 次迭代；不等距時用 5% 分位常數）（`irSignalProcessing.ts:94-98`；`whittakerBaseline.ts:77-101`）；使用者啟用五點基線時改用五點線性內插（`irManualBaseline.ts:53-59`）。
  - 平滑：三點 [1,2,1]/4（`:102`）。
  - 門檻（`irPeakConfig.ts:6-19`）：高度 ≥ 3σ 且 ≥ 最大訊號 2%；拓撲突起 ≥ 6σ 且 ≥ 2%；±60 cm⁻¹ 視窗內訊號範圍 < 8σ 視為平坦區、不出峰。檔頭註明「工程預設，未校準」。
- `reRunAutoPeakDetection`（「自動尋峰」按鈕，`spectrumParser.ts:3469-3574`）：數值檔重跑 `detectPeaksFromSeries`（預設 14），保留所有人工標記，並排除使用者刪過的與落在人工標記容差內的自動峰；容差 IR 6、¹H 0.03、¹³C 0.4、其他 0.2（`:3493-3509`）。
- 分析時 IR 會再算一次：`prepareIR` 對**數值** IR 把 `processIRSeries` 偵測的峰（排除與人工標記重疊者）加入分析輸入，原註解寫「Numeric IR keeps its detected peaks」；影像 IR 則只用頁面上的峰清單，不再背後補自動峰（`irSignalProcessing.ts:179-206`，註解在 `:197-198`）。**推測**：數值 IR 使用者在第 1 頁刪掉的自動峰，分析時可能又被補回（刪除紀錄 `deletedPeakIds` 在此處未見使用）；未驗證。
- 第 1 頁「點曲線標記」的自動貼合（snap）：點在**數值曲線**時，取點擊 x ±（x 範圍 × 1.8%）內 y 最小（IR，吸收谷）或最大（其他）的點（`spectrumParser.ts:3657-3712`，視窗在 `:3687`；呼叫端 `App.tsx:1193-1203`）。以 IR 範圍 400–4000 計約 ±65 cm⁻¹、¹H 0–12 ppm 約 ±0.22 ppm（算術推得）。IR 一律用「y 最小」，不看強度尺度（`App.tsx:1193-1196`）；**推測**：吸光度向上的數值檔會貼到錯方向。
- 圖片上點擊標記**不貼合**：直接記像素位置；IR 若有描線，強度改取描線在該 x 的值（`spectrumParser.ts:1416-1424, 3033`；`V12_CONFIG.useV12Constraints` 預設 true，`v12Config.ts:77`）。

#### 2.1.2 IR 圖片描線（`traceIRPixels`，`irSignalProcessing` 的上游）
- 位置：`src/engines/scientificEngines/irImageTrace.ts:1-29`。每個 x 欄位找「墨跡」連續段（最小色值 < 145 或色差 > 60，透明度 > 100），段長 > max(10, 繪圖框高 15%) 者丟掉，列墨跡密度 > 0.9 且色度 < 40 者視為格線丟掉；以「色度＋與前一點的連續性」打分，最高兩名分差 < 0.05 或候選 > 8 段的欄位**跳過不描**（`:12-24`）。
- 輸出 `{pixels, quality}`，`quality = 描到的欄數／總欄數`（`:27`）；`irDataQuality = quality × 0.5`（`spectrumParser.ts:2504`）。
- 檔頭註明「No interpolated or AI supplied peaks」（`irImageTrace.ts:2-5`）。
- 預設繪圖框由 `detectPlotBoundariesFromPixels` 取得（`spectrumParser.ts:2481-2489`）。

#### 2.1.3 NMR／MS 圖片的自動尋峰
- 先呼叫 `POST /api/digitize-spectrum`（`spectrumParser.ts:2506-2515`）。伺服器端：IR 一律 422；沒有 `GEMINI_API_KEY` 回 503；有金鑰才呼叫 `gemini-2.5-flash`（可由 `GEMINI_MODEL` 覆寫），schema 要求回傳 `peaks[{x,y,width,label}]`（`server.ts:240-308`，`.env.example:4-5`）。回傳峰先過物理範圍篩選（¹H −1–16、¹³C −5–240、MS 1–5000，`spectrumParser.ts:2525-2532`）；schema 未要求像素座標，所以像素位置用預設校正反算（`:2550-2555`；`server.ts:291-303`）。
- 失敗或無峰時改用本地 Canvas 掃描（`spectrumParser.ts:2576-2799`）：
  - 背景亮度由四個角落取平均，< 115 判深色背景（`:2577-2592`）。
  - 水平掃描最多 900 欄（`stepX = max(1, ⌊plotW/900⌋)`），每欄找「與背景對比」連續段（強度 = 亮度對比 + 色差×0.45，> 20）；段厚 ≤ max(18, 框高×0.45)；候選 ≤ 6 段才採用；評分 = 0.8×對比 + 0.35×平均飽和度 + 突起獎勵(≤28) − 連續性罰分（IR 才有）；最佳段對比 > 22 才算有效欄（`:2598-2713`）。
  - 有效欄 ≥ 5 且樣本 ≥ 10 才尋峰：基線取 15 百分位，動態門檻 `clamp(基線+12, 18, 45)`，交給 `detectPeaksFromSeries`；取最高 18 個，再依位置排序（`:2737-2761`）。
  - 低解析度（寬 < 360 或高 < 220）、對比 < 38、線寬 > 8、或繪圖框不確定者，單峰信心上限 0.62；其餘 0.74–0.82（`:2765-2782`）。
- 信心不足（`isAxisUncalibrated`）且沒有任何訊號時，回傳空峰並附訊息「系統未產生任何假 peak」（`spectrumParser.ts:2204-2250`）。

### 2.2 自動標記（auto-annotation）
- **未查到**獨立於尋峰的「自動標記」功能（例如自動指派官能基到峰、自動寫標籤）。圖片峰的 `label` 預設是 `"${位置}"` 或 `"Pixel (x, y)"`（`spectrumParser.ts:2290-2292`）；數值峰標籤由 `buildSignalAnnotationsFromPeaks`（`spectrumParser.ts:213-237`）產生，來源標 `ALGORITHM`／`AI`。
- 半自動：使用者切換氘代溶劑時，`applyNmrSolventTagging` 會把落在溶劑殘峰附近（¹H ±0.06 ppm、¹³C ±0.6 ppm）的峰自動標成 `SOLVENT`；使用者明確設定過分類的峰不動（`workbenchOrchestrator.ts:403-430`；`App.tsx:1355-1366`）。
- `SignalCharacterizationEngine.characterizeSpectrumSignals`（含峰面積梯形積分、`measurePeakGeometry`）在 `src` 內除自身外**未查到呼叫者**（`signalCharacterizationEngine.ts:34, 917, 952`）。編輯路徑的 `measureSpectrumSignals` 明寫「不做化學推論、不推積分」（`:16-19`）。

### 2.3 自動／半自動座標校正
| 項目 | 現況 | 出處 |
|---|---|---|
| 繪圖框偵測（所有圖片） | 有。在底部 55–96% 高度的列中，找暗像素（亮度 < 150）最多的列，且暗像素 ≥ 寬度 45%，當作 X 軸；左右界取該列第一個與最後一個暗像素；上界固定 `max(8, 6% 高)`。不符則退回固定比例並標 `PLOT_BOUNDARY_UNCERTAIN` | `spectrumParser.ts:1459-1525` |
| 預設座標範圍（所有圖片） | IR 400–4000（降序）、¹H 0–12、¹³C 0–220、MS 30–300，線性鋪在繪圖框上 | `spectrumParser.ts:177-188, 1527-1586` |
| 校正來源標記 | IR 圖片：`DEFAULT_FALLBACK`；非 IR 圖片：偵測到框為 `AI_DETECTED`（信心 0.78／Gemini 成功 0.86），否則 `PLOT_BOUNDARY_UNCERTAIN`（0.44） | `spectrumParser.ts:2491-2499` |
| 自動讀 X 軸刻度或刻度文字 | **未查到**（無 OCR、無刻度偵測） | — |
| 自動挑校正點 | **未查到**；校正點全由使用者點選／手填。輸入框的初值只是預設值，註解寫明「絕不自動套用為已校正」 | `App.tsx:397-440` |
| 繪圖框的人工調整 | `WorkbenchOrchestrator.updatePlotBoundaries`（`workbenchOrchestrator.ts:861-870`）→ `updateImagePlotBoundaries`（`spectrumParser.ts:1431-1457`）存在；**src 內未查到 UI 呼叫端** | 同左 |
| 數值檔的位移平移 | `applyNumericShiftOffset`（`spectrumParser.ts:3628`）存在；**src 內未查到呼叫端** | 同左 |
| 三點校正品質判定 | R² ≥ 0.998 且標準化 RMSE ≤ 0.015 → GOOD；R² ≥ 0.985 且 ≤ 0.045 → ACCEPTABLE；其餘 POOR；方向不一致一律 POOR | `spectrumParser.ts:1660-1680` |
| 線性度警告 | 兩點／三點直線校正：任一點殘差 > 跨度 0.5% 顯示「座標軸可能非線性，建議使用分段線性模式」，僅提示不阻擋 | `axisCalibrationConfig.ts:17-19`；`axisCalibration.ts:84-90`；`App.tsx:2878-2899` |

---

## 3. 紅外線座標校正資料流

1. **基準點輸入**（第 2 頁，僅 IR 圖片可用分段）
   - 狀態：`calibPointA/B/C`（`App.tsx:269-286`）、`calibPointD/E`（`:290-301`）、勾選 `piecewiseIncluded`（`:302-304`）、預設斷點勾選 `piecewisePresetOn`（`:305`）、目前點圖目標 `nextCalibTarget`（`:306-308`）、模式 `calibrationMode`（`:264-266`）。
   - 輸入方式：點原圖（`SpectrumViewer` 的 `onPickImagePixel`，`SpectrumViewer.tsx:656-657`；`App.tsx:2458-2522`）與手填數字框（aria-label「校正點 A 像素 X」「…物理波數」等，`App.tsx:2621-2723, 2794-2825`；D、E 在 `PiecewiseCalibrationControls.tsx`）。
   - 預覽（不寫入）：`calibrationCheck`（`buildCalibrationCheck`，`axisCalibrationPanel.ts:33-48`）與 `liveCalibrationPreview`（`App.tsx:508-575`）；表格 `CalibrationCheckTable` 列出輸入值／換算值／差值（`components/CalibrationCheckTable.tsx`）。
2. **驗證**（`buildPiecewiseAxis`，`axisCalibration.ts:57-80`）：
   - 點數 2–5（`axisCalibrationConfig.ts:7-8`）；像素間距 ≥ 3 px（`:10`）；數值差 ≥ 跨度 0.2%（`axisCalibration.ts:63`）；依像素排序後數值必須一路單調（`:64-65`）；每個輸入點回算誤差須 ≤ max(0.05, 跨度×0.0002)（`:75-78`；`axisCalibrationConfig.ts:14-15`）。失敗時回傳繁中錯誤、`calibrationFailed:true`，不套用。
3. **斷點 2000 預設**（`presetKnots`，`axisCalibration.ts:33-54`）：
   - 勾選後，若相鄰兩個使用者點跨越 2000，在其間依 2:1 像素比內插出一個推定結點；若所有點在 2000 同一側，沿最近一段外推到 2000，再以另一側斜率（×2 或 ÷2）加一個延伸點（延伸量 `extensionPhysical:2000`）。推定結點標 `inferred:true`。
   - 預設來自「一位使用者的實測三點（3000→px 331、1500→px 824、500→px 1319）」，其他儀器不一定適用，因此為選用（`axisCalibrationConfig.ts:36-55`）。
4. **轉成物理座標**
   - 分段線性：`physicalFromPixel`／`pixelFromPhysical` 在相鄰結點間線性內插，兩端沿用最近一段斜率外推（`axisCalibration.ts:17-30`）。
   - 統一入口 `SpectrumParser.pixelToPhysicalX`（`spectrumParser.ts:1298-1339`）：優先 `piecewiseKnots`，其次 `slope/intercept`（兩點／三點 OLS），再次 `referencePointA/B`，最後才是框內預設線性。IR 專用的 `pixelIRX` 有同樣優先序（`irManualBaseline.ts:24-30`）。
   - 套用：`handleApplyCalibration`（`App.tsx:1369-1466`）→ `applyPiecewiseCalibration`（`workbenchOrchestrator.ts:805-846`）→ `calibrateImageFromPiecewise`（`spectrumParser.ts:1763-1815`；來源標 `USER_CORRECTED`、`confidence 0.98`、`calibrationMode:'PIECEWISE'`）→ `recomputeImageSignalsWithCalibration`（`spectrumParser.ts:1893-2122`）：把每個標記從**原始像素**重算物理波數（`:1921-1946`）、描線轉成物理曲線（`:2032, 2086`），並**不會**自動補峰（`:2046-2054`）。
   - 重複套用永遠從原始像素重算，不累積（測試 `tests/irPiecewiseUi.test.ts:22-45`）。
5. **儲存**：`updateSpectrumForModality('IR', calibrated)` 寫入 `spectra.IR`（`App.tsx:351-384, 1392`）；每次更新 `dataVersion+1`、`irProcessingApplied:false`（`:356`）。記憶體內，**無持久化**。
6. **之後讀它的模組**（以 `imageCalibration / piecewiseKnots / pixelIRX / irPixelCurve` 在 `src` 內的引用歸納）：
   - `spectrumParser.ts`（37 處）：座標轉換、標記重算、自動尋峰、校正狀態判斷（`isSpectrumCalibrated`、`isUserCalibratedSource`，`:143-175`）。
   - `scientificEngines/irManualBaseline.ts`（`pixelIRX`、`physicalIRInputs`，`:16-40`）→ 被 `irSignalProcessing.ts`（`:36, 183, 149`）、`components/IRCalibrationTools.tsx`、`components/PeakObservationTable.tsx`（`:22, 30`）使用。
   - `scientificEngines/irSignalProcessing.ts`：`prepareIR`（`:179`）、`irImageRangeCovered`（`:143-151`）、`irCalibrationTrusted`（`:161-177`，使用者校正來源＋分段需 ≥ `irMissingBand.minUserCalibrationPoints` 個使用者點且涵蓋窗；兩點永不被信任；三點看殘差）。
   - `carbonylClasses.ts:95-96`、`reasoning/sixStepAnalysis.ts:9, 34`（缺羰基扣分等，是否啟用取決於上述兩函式）。
   - `ui/calibrationStatus.ts`（標籤與提示）→ `ui/dataCheck.ts:58`、`App.tsx:762, 802, 865, 1875, 2287`（上傳槽標籤、第 2 頁按鈕、資料檢查、診斷文字）。
   - `components/SpectrumViewer.tsx:153-162, 323-325`（繪圖、顯示 R²）。
   - `signalCharacterizationEngine.ts:940, 1015`、`scientificEngines/evidenceLedger.ts:49`。
   - 兩點校正對「缺羰基」類判斷永不被信任，這是設計（`irSignalProcessing.ts:153-160` 註解）。

---

## 4. 圖片處理能力

### 4.1 影像讀取
- 瀏覽器端：`FileReader.readAsDataURL` → `Image` → `canvas.getContext('2d').drawImage` → `getImageData`（`spectrumParser.ts:2451-2479`）。Node／無 DOM 環境回傳固定 800×450 的空殼（`:3728-3755`）。
- 支援副檔名：`png、jpg、jpeg、webp`（`:3722-3724`）；介面 accept 同（`App.tsx:1933`）。檔案 ≤ 12 MB（`:3720`）。
- 原圖整張以 data URL 存在狀態裡（`originalImageUrl`，`:2801-2805`）。

### 4.2 裁切
- **未查到**使用者可操作的裁切功能。繪圖框只用於內部掃描範圍（見 §2.3、§2.1.2–2.1.3），不裁切影像。人工調整繪圖框的函式存在但無 UI 呼叫端（§2.3）。

### 4.3 基線
- IR 數值／已校正 IR 描線：自動不對稱基線，或使用者五點基線（§2.1.1）。
- IR 圖片未校正且未設 Y 軸範圍時，強度尺度記為 `UNKNOWN`，註明「相對影像尺度（非吸光度）」，不轉吸光度（`spectrumParser.ts:2504`；`irSignalProcessing.ts:184, 206`；`IRCalibrationTools.tsx:40`）。
- 圖片 NMR／MS：Canvas 掃描只取 15 百分位當動態門檻基線（`spectrumParser.ts:2739-2745`），無獨立基線扣除。
- 數值非 IR：`preprocessContinuousSeries` 有線性基線＋Savitzky–Golay 5 點平滑（係數 −3, 12, 17, 12, −3 /35），用於產出「processed」資料（`spectrumParser.ts:420-473`）。**推測**：此路徑的結果存於 `processedData` 欄位，尋峰函式吃的是 `rawPoints`（`:925`），未驗證 `processedData` 是否被下游使用。

### 4.4 峰偵測
見 §2.1。

### 4.5 強度換算
- 數值 IR：`resolveIRScale` 依 Y 單位字串辨別吸光度／穿透率／百分穿透／正規化／未知（`irSignalProcessing.ts:9-15`）；`toAbsorbance` 對穿透率取 −log₁₀(T)，T ≤ 0 或 > 1 回傳 null（`:53-61`）。分析時峰高以「基線相對訊號 ÷ 最大值 × 100」表示（`:122, 125`）。
- IR 圖片：Y 為 `100×(框底−py)/(框底−框頂)` 的**相對**值（`spectrumParser.ts:2504, 2032`）；使用者可在 IR 面板填「Y 軸下端／上端」改變範圍（`IRCalibrationTools.tsx:32`；`irManualBaseline.ts:31-34`）。
- 其他圖片：`pixelToPhysicalIntensity`（`spectrumParser.ts:1394-1409`）；Gemini 回傳的 y 夾在 5–100（`:2547-2549`）。
- 表中「基線相對強度」顯示：穿透率 100−y（`PeakObservationTable.tsx:30-35`）。

### 4.6 多重性與積分怎麼得到；程式內已註明的限制
**多重性、積分、J**
- 數值檔：僅當檔案有第 3 欄（積分）、第 4 欄（多重性）、第 5 欄（J，可帶 `J=`、以逗號或斜線分隔）時讀入（`spectrumParser.ts:855-885`；純文字備援 `:1181-1182`）。
- 圖片或手動：使用者在第 1 頁輸入。點圖前可先在右欄設定「新標記」的多重性、積分、碳類型（`App.tsx:251-257, 1130-1137, 1291-1298`）；之後在標記清單逐列編輯（`PeakObservationTable.tsx:59-62`）。
- 自動偵測出的峰：`integration:null`、`multiplicity:null`（數值，`spectrumParser.ts:519-520, 616-617`）；圖片峰 `multiplicity` 只有在標註類型為 MULTIPLET 時填 `'m'`（`:2354`）。
- **未查到**由曲線算 NMR 積分或判多重性的程式。IR 峰面積由 `processIRSeries` 對半高寬範圍梯形積分，只用於 IR（`irSignalProcessing.ts:120`）。

**程式內已註明的限制（逐條附出處）**
1. 「校正後要按自動尋峰才出峰」：屬實。
   - 註解：「v1.3.2: no automatic marking on load / calibration. The curve is searched for peaks only when the user asked (irAutoPeaksRequested)…」（`spectrumParser.ts:2046-2048`）。
   - 「自動尋峰」才設 `irAutoPeaksRequested: true`，且要求已使用者校正（`spectrumParser.ts:3577-3585`）。
   - 使用者提示（`App.tsx:1098`）。
   - 測試註解：「calibration no longer marks peaks by itself; the page-1 button 『自動尋峰』 does」（`tests/irRecalibrationPeaks.test.ts:17`；`tests/v12/v132AutoMarks.test.ts:14-15`）。
   - 清空全部標記時會把 `irAutoPeaksRequested` 重設為 false（`spectrumParser.ts:3415`）。
2. 使用者刪除的自動峰，重新校正後不再回來（`deletedPeakIds`，id 跟著像素）（`spectrumParser.ts:2046-2053`；測試 `tests/v12/v132AutoMarks.test.ts:14-15, 80`）。
3. 標記偏離峰頂：
   - `measureIRBandMorphology`：標記不在曲線局部極大上時回傳 `UNRESOLVED`、不給 FWHM；註解「A mark off the actual peak top does not define a measured FWHM」（`irSignalProcessing.ts:45-46`）。標記在峰端點、或所在處訊號 ≤ 0 時同樣回 `UNRESOLVED`（`:44`）。
   - 強 C=O 判定對標記位置敏感：合成譜上 1741 的標記（偏離 1737 峰頂 4 cm⁻¹）比值 0.48，旗標關時**不算強羰基**、旗標開時才算（`tests/v12/v132StrongCarbonyl.test.ts:91-112`）。峰表標記 1730–1745 位置不影響判定（同檔 `:114-119`）。
   - **「偏離峰頂 12 cm⁻¹ 失敗」這個數字：未查到明文限制。**（對 `12 cm` 搜尋 `src`、`tests`、`notes/v1.4.2`、`notes/v1.4.3`、根目錄各 changelog，命中的 12 cm⁻¹ 都是別的事：¹H 候選評分中 992 cm⁻¹ 標記在反式烯帶 960–980 窗外 12 cm⁻¹，見 `tests/v14/v142AlkeneOOP.test.ts:92-93`、`tests/v14/v142Ir2Snapshot.test.ts:46`。）
4. 圖片 IR 沒有「確認完整」設定點，因此依賴「IR 涵蓋」的功能在產品中走「未涵蓋」分支：`notes/v1.4.2/KNOWN_LIMITS.md` 第 14、15 節。這屬科學引擎的限制，與介面改版無直接關係，列出供參考。
5. 圖片 IR 路徑對負向證據等「沒有量測」：`notes/v1.4.2/KNOWN_LIMITS.md` 第 10 節末段。
6. 圖片 IR 只描線不自動出峰、也禁用生成式 AI 取代實測：伺服器回應文字「IR 請使用瀏覽器原始像素擷取與手動座標校正；不接受生成式 AI 峰值替代實測」（`server.ts:243`）。
7. 圖片的 `irPixelCurve` 品質：欄位候選不唯一時**跳過**不描、不內插（`irImageTrace.ts:2-5, 24`）。
8. 預設座標的 NMR 圖片：狀態標籤與 `isSpectrumCalibrated` 不一致（§1.2），並在 `ui/calibrationStatus.ts:5-9` 註解說明這是刻意設計：標籤看來源、不看引擎可用旗標。
9. JCAMP 單位：µm／nm 軸會換算成波數但點在 cm⁻¹ 上不等距，尋峰器改用常數基線（`notes/v1.4.2/KNOWN_LIMITS.md` 第 13 節；`spectrumParser.ts:1064`）。
10. 數值文字譜上限 50,000 點（`spectrumParser.ts:1058`；JCAMP 不受此行限制）。

---

## 5. 圖片種類判別（IR 或 NMR）

| 判別方式 | 有／無 | 出處 |
|---|---|---|
| 使用者選（點哪個上傳槽；上傳後焦點自動切到該槽） | **有（唯一的方式）** | `App.tsx:1872-1938, 1030-1068`；`handleSelectModality`（`:389-441`） |
| 檔名 | 無。檔名只用來看副檔名（判斷圖片 vs. 數值）與取 `ext`；檔名不決定模態 | `spectrumParser.ts:3721-3724, 1038-1056` |
| 圖片內容（OCR、座標軸單位、曲線形狀） | 無 | 未查到 |
| 數值檔內容（表頭 `wavenumber`／`ppm`／`m/z`） | 僅用來**找 X/Y 欄**，不用來改模態：`KNOWN_X_HEADER_REGEX`／`KNOWN_Y_HEADER_REGEX`（`spectrumParser.ts:37-42`），欄位偵測 `detectNumericColumns`（`:239-393`） | 同左 |
| JCAMP 檔頭 | 用 `##XUNITS` 等換算單位與強度尺度，不改模態 | `spectrumParser.ts:1062-1067`；`scientificEngines/jcampAdapter.ts` |
- 若使用者把 NMR 圖片放進 IR 槽，程式沒有任何檢查會發現（**推測**，沒有執行驗證；讀碼未見任何跨模態檢查）。
- Gemini 的提示詞只在「請檢查此圖片是否為清晰的 ${spectrumType} 光譜圖」，`spectrumType` 就是使用者選的槽；`isReadableSpectrum=false` 時回空峰（`server.ts:262-265`）。

---

## 6. 已安裝且可用於影像處理的依賴（只盤點，不安裝）

`package.json` 直接依賴與 `node_modules` 實際版本／授權（以各套件 `package.json` 為準）：

| 套件 | 版本 | 授權 | 與影像處理的關係 |
|---|---|---|---|
| `@google/genai` | 2.28.0（宣告 ^2.4.0） | Apache-2.0 | 呼叫 Gemini；只在伺服器端用（`server.ts:5`），非 IR 圖片的選用路徑 |
| `jcampconverter` | 9.6.4 | MIT | 解析 JCAMP，非影像 |
| `xlsx` | 0.20.3（SheetJS CDN tgz） | Apache-2.0 | 讀 Excel，非影像 |
| `@rdkit/rdkit` | 2026.9.1 | BSD-3-Clause | 化學結構（SMILES）與 2D 繪圖，非光譜影像 |
| `react` / `react-dom` | 19.3.0 | MIT | UI |
| `vite` / `@vitejs/plugin-react` / `tailwindcss` / `@tailwindcss/vite` | 8.3.4／^6.1.1／4.3.3／^4.3.3 | MIT | 建置與樣式 |
| `lucide-react` | 0.546.0 | ISC | 圖示 |
| `motion` | 12.43.0 | MIT | 動畫 |
| `express` | 4.22.3 | MIT | 伺服器 |
| `mf-finder` | 3.4.25（dev） | MIT | 分子式搜尋 |
| `playwright` / `@playwright/test` | 1.64.0 | Apache-2.0 | E2E；Chromium 可用，但不是產品依賴 |
| `vitest` | 3.2.4（dev） | MIT | 單元測試 |

- **沒有**任何專用影像處理套件（`sharp`、`pngjs`、`jimp`、`canvas`、`opencv`、`tesseract`、`pixelmatch`、`upng` 等）。在 `node_modules/.pnpm`（共 277 個條目）用名稱搜尋未命中。
- 間接依賴中與數值處理有關的：`ml-spectra-processing@14.35.1`、`ml-matrix@6.15.0`、`fft.js@4.0.4`、`ml-array-median@1.1.6`（皆 MIT）。它們不是 `package.json` 直接依賴，`src`／`tests`／`scripts` 內**沒有任何 import**（搜尋結果為空）。`vendor/median-select` 是專案自己的 quickselect，經 `pnpm-workspace.yaml` overrides 取代 `median-quickselect`（`vendor/median-select/package.json:4`）。
- 瀏覽器內建能力（非套件，但目前實際使用）：Canvas 2D、`FileReader`、`Image`、`getImageData`（`spectrumParser.ts:2451-2479`）。
- 自家實作的數值演算法（非套件）：Whittaker 不對稱基線（`whittakerBaseline.ts`，引用 Eilers 2003，DOI 10.1021/ac034173t）、拓撲突起、OLS、分段線性（`axisCalibration.ts`）、IR 像素描線（`irImageTrace.ts`）。
- `THIRD_PARTY_NOTICES.md` 與 `public/THIRD_PARTY_NOTICES.txt` 存在；`scripts/append-npm-notices.mjs` 於建置時追加 npm 授權。

---

## 7. 樣式現況

### 7.1 組織方式
- 樣式檔只有兩個，由 `src/main.tsx:3` 引入 `index.css`；`index.css:1-3` 依序 `@import "tailwindcss"`（Tailwind v4，由 `vite.config.ts:1, 14` 的 `@tailwindcss/vite` 外掛處理）與 `./theme-light.css`。**沒有** `tailwind.config.*`、`postcss.config.*`（`ls` 查證）。
- `index.html` 在 `<html>` 上寫死 `data-theme="light"`（`index.html:2`）。沒有任何切換 UI（`src` 內 `data-theme` 只有 CSS 選擇器使用）。
- 字體：`index.css:5-18` 以 `@layer base` 設 `Plus Jakarta Sans` 與 `.font-mono`＝`IBM Plex Mono`；兩者由 `index.html:14-16` 從 Google Fonts 載入（外部連線）。
- 版面：`<main class="sr-main-scroll">` 是唯一捲動區（`App.tsx:1746`；`index.css:67-94`）；最大寬 `max-w-[1600px]`（5 處）。
- 列印：`@media print` 把捲動容器展開、隱藏 `.no-print`（`index.css:96-124`）。

### 7.2 「深色寫法＋變色表」的做法（關鍵事實）
- JSX 內的類別全按深色主題寫（`bg-slate-950`、`text-cyan-300`…），淺色靠 `theme-light.css` 在 `:root[data-theme="light"]` 下**重新定義 Tailwind 的 `--color-<色相>-<色階>` 變數**達成，不改類別名稱（`theme-light.css:1-3`；`scripts/gen-light-theme.mjs:1-4, 12-30`）。
- `theme-light.css` 是**自動產生**（頭註明「Do not edit by hand」，240 行），由 `node scripts/gen-light-theme.mjs` 讀 `node_modules/tailwindcss/theme.css` 產生；中性色與彩色各一張色階對映表（`gen-light-theme.mjs:15-18`）。
- 產生檔內有 1 處非 oklch 的值：`--color-slate-900: #ffffff;`（`theme-light.css:166`，對應產生器的 `'white'`）。
- 產生器之外的手工補丁在 `index.css:126-141`：`.text-slate-950`、`.bg-amber-400`、`.hover:bg-amber-400`、`.bg-emerald-400`、`.bg-purple-400` 在淺色模式的覆寫。

### 7.3 色彩、字體、間距定義在哪裡
| 類別 | 位置 |
|---|---|
| 集中的 CSS 變數（`--sr-*`） | `index.css:21-61`：頁面底色／字色、捲軸、品牌字色、**光譜圖用色 11 個**（`--sr-plot-*`）。深色值在 `:root`，淺色值在 `:root[data-theme="light"]` |
| `--sr-*` 實際被引用處 | `SpectrumViewer.tsx` 13 次、`App.tsx` 2 次（`text-[color:var(--sr-brand-navy|blue)]`，`App.tsx:1487-1488`）、`index.css` 內部 |
| Tailwind 色板類別 | 分散在每個 tsx（§7.4） |
| 字級 | 大量用任意值 `text-[11px]`（105 處）、`text-[10px]`（70 處）、`text-[15px]`（1 處）；其餘為 Tailwind 預設 `text-xs/sm/base/xl`（**未做集中字級定義**） |
| 間距／圓角 | 全是 Tailwind 預設類別（`px-3 py-1.5 rounded-lg gap-2…`）；**未查到**自訂間距或圓角變數。少數任意尺寸：`w-[34rem]`、`min-w-[240px]` 等（各 1 次） |
| 內嵌 `style={{...}}` 色彩 | 未查到（搜尋 `style={{` 含 color／background／fill／stroke／border 為 0 筆） |

### 7.4 寫死顏色的地方
- **tsx 內寫死 hex（`#rgb`／`#rrggbb`）共 41 處**（不含 SMILES 的 `C#C`）：
  - `components/SpectrumViewer.tsx`：22 處（`#06b6d4`、`#020617`、`#f43f5e`、`#a855f7`、`#64748b`、`#10b981`、`#f59e0b`、`#f8fafc`、`#38bdf8`；行 685, 708, 717, 765-772, 823, 834, 843, 1016, 1039, 1051, 1082-1087, 1113-1118）。
  - `App.tsx`：10 處，全在校正點標示色（`#22d3ee`、`#f59e0b`、`#c084fc`、`#34d399`、`#f472b6`；`App.tsx:2410-2454`）。
  - `components/IRCalibrationTools.tsx`：9 處（IR 基線疊圖 `#22d3ee`、`#111827`、`#fbbf24`、`#d97706`、`#fff`；行 40, 48-57）。
  - `PiecewiseCalibrationControls.tsx`：0 處。
- `rgb()`／`hsl()`：0 處（`src` 內搜尋，不含 `theme-light.css` 的 `oklch()`）。
- 這些寫死 hex 不會隨 `data-theme` 改變（除了 `SpectrumViewer` 已改用 `--sr-plot-*` 的部分）。
- Tailwind 色彩類別使用量（`bg-/text-/border-/ring-/from-/to-/via-/divide-/fill-/stroke-/placeholder-/shadow-` ＋色相）：tsx 合計 **1,174 處**。依色相：slate 658、cyan 182、amber 145、emerald 76、rose 39、violet 20、white 18、sky 15、purple 10、blue 5、pink 4、red 2（以「類別前綴＋色相」計；一個元素可有多個）。
- 依檔案（前 10）：`App.tsx` 401、`StructureSpectrumValidationPage.tsx` 138、`SpectrumViewer.tsx` 105、`ui/FunctionalGroupTab.tsx` 94、`ui/DiagnosisTab.tsx` 68、`CompositionPanel.tsx` 52、`ReportExportModal.tsx` 43、`ui/ConclusionCard.tsx` 42、`ui/InputSummaryTab.tsx` 39、`ui/CandidateEvidence.tsx` 29。
- 不同元件重複貼同樣的長類別字串（例：`ui/DiagnosisTab.tsx:1` 的 `BTN` 常數）；**未查到**共用的按鈕／卡片元件或樣式函式。**推測**：同一種卡片／按鈕在 `App.tsx` 內各自重複書寫（`App.tsx:1805, 1817, 1858, 2074…` 的按鈕類別字串彼此相近但不相同）。

---

## 8. 依賴版面的測試

### 8.1 總覽
- E2E（Playwright，`playwright.config.ts:1-2`）：`tests/e2e/` 共 15 個 spec＋`helpers/ui.ts`，合計 925 行；視窗 1440×1000；以 `dist/server.mjs` 的正式建置版執行（需先 `pnpm build`）；用 Chrome channel。
- 純函式／伺服器端渲染單元測試：`tests/ui/*.test.ts`（13 個檔，另有 1 個輔助檔 `s1Analysis.ts`），其中 3 個讀 DOM 字串：`tests/ui/resultTabsRender.test.ts`、`tests/ui/nmrshiftdb2Notice.test.ts`、`tests/ui/nmrshiftdb2NoticeCard.test.ts`（`renderToStaticMarkup`，`resultTabsRender.test.ts:1-2`）。`tests/ui/__snapshots__/diagnosticSummary.test.ts.snap` 是診斷摘要**文字**快照，不是 DOM。
- `src/App.tsx` 沒有被任何 vitest 測試匯入（搜尋 `from '…App'` 為空）。App 級行為只被 E2E 測。
- 有一支守門腳本 `scripts/check-testids.mjs`：對照 `notes/v1.2.2/testids.baseline.json`（65 個 id），任何基準 id 消失即 exit 1；我執行過一次（唯讀）：「baseline 65 ids, now 97; missing 0; new 32」。

### 8.2 E2E 依賴的三種東西（逐檔計數）
| 檔案 | testid | getByRole | getByText | getByLabel | locator( | input[type=file] | nth/first/last |
|---|---:|---:|---:|---:|---:|---:|---:|
| composition-panel-v12 | 25 | 2 | 0 | 1 | 5 | 2 | 14 |
| composition-panel-v121 | 20 | 2 | 0 | 1 | 4 | 2 | 5 |
| composition-panel | 15 | 2 | 0 | 2 | 1 | 1 | 3 |
| desktop | 2 | 13 | 9 | 1 | 7 | 3 | 13 |
| evidence-guided-ui | 5 | 8 | 2 | 10 | 8 | 2 | 8 |
| experiment-flag | 2 | 2 | 0 | 1 | 1 | 1 | 1 |
| explicit-analysis | 7 | 4 | 1 | 1 | 1 | 1 | 1 |
| ir-original-baseline | 9 | 14 | 2 | 10 | 3 | 1 | 4 |
| ir-piecewise-calibration | 11 | 6 | 5 | 4 | 3 | 1 | 3 |
| observation-editing | 6 | 9 | 0 | 12 | 9 | 1 | 3 |
| result-detail-tabs | 22 | 12 | 1 | 1 | 14 | 1 | 10 |
| result-tabs | 60 | 38 | 1 | 5 | 13 | 5 | 12 |
| six-step-reasoning | 10 | 4 | 0 | 1 | 2 | 1 | 3 |
| spectrum-tags | 0 | 7 | 1 | 0 | 10 | 3 | 3 |
| v11-baseline | 2 | 5 | 1 | 1 | 1 | 1 | 1 |
| helpers/ui.ts | 3 | 1 | 0 | 0 | 5 | 0 | 3 |

最強的版面耦合：
1. **六個 `input[type=file]` 的 DOM 順序**。程式註解寫明「六個 input[type=file] 的 DOM 順序固定（E2E 依序號操作），而且網頁一載入就存在」（`App.tsx:1869-1870`）。E2E 以 `.first()`、`.nth(1)`…指定 IR／¹H…（例：`tests/e2e/desktop.spec.ts:28, 52-53`；`tests/e2e/spectrum-tags.spec.ts:11-16`；`tests/e2e/result-tabs.spec.ts:12, 70, 105`；其餘見 §8.3 清單）。
2. **繁中按鈕／標籤文字**（精確比對）：
   - 步驟列：`/^第 3 頁.*化學判讀/`（`desktop.spec.ts:35, 55`；`v11-baseline.spec.ts:18`）。
   - 模式列：`Mode A：實驗證據 → 官能基判讀 → 候選結構推論`、`Mode B：輸入結構 → 預測光譜`（`desktop.spec.ts:10-11, 19`）。
   - 其他：`開始分析`、`新增標記`、`重設五點基線`、`套用 IR 設定`、`MS/MS 可能碎片`、`ToF-SIMS 表面離子假設`、`執行反向光譜預測`、`分子式（選填）`（aria-label）、`Mode A 輸入證據中心`、`化學判讀與結構推論（Interpretation）`（視覺隱藏的 `<h1>`，`App.tsx:3038-3039` 註解明寫「E2E 以這串文字確認已進入第 3 頁」）、`模型相容度：`、`De novo 搜尋狀態與界限`（`desktop.spec.ts:10-38`；`v11-baseline.spec.ts:9-20`）。
   - 上傳槽標籤：`＋加入`、`已校正 ✓（兩點）`、`預設座標（未校正）`、`座標來自數值檔`、`尚未校正：¹H NMR`、`已由你校正（兩點）`、`兩點線性座標校正成功`（`spectrum-tags.spec.ts:17-51`）。這些文字由 `ui/calibrationStatus.ts` 與 `App.tsx` 產生，且有對應單元測試 `tests/ui/calibrationStatus.test.ts`。
   - 分頁標籤名稱（`getByRole('tab',{name})`）：`圖譜官能基／預測結構／分子式與搜尋／輸入與校正／診斷`（`tests/e2e/helpers/ui.ts:17-24`）。
3. **role／結構選擇器**：`getByRole('group',{name:'光譜檔案'}).locator('> div')`（直接子 div 結構，`spectrum-tags.spec.ts:7`）；`page.locator('form').filter({has: getByRole('button',{name:'新增標記'})})`（`desktop.spec.ts:30`）；`row.locator('details').first()`＋`summary`（`helpers/ui.ts:9-12, 31-36`）。
4. **自訂 data 屬性**（非 testid）：`[data-calibration-kind=DEFAULT_COORDS|NUMERIC|USER]`、`[data-calibration-reminder]`（`spectrum-tags.spec.ts:41-48`；來源 `App.tsx:1909, 2304, 2262`）。`data-sr-viewer` 在 `SpectrumViewer.tsx:283`（測試未直接用）。
5. **分頁面板「全部渲染、非作用中者 `hidden`」**：`ResultPanels` 讓 5 個面板一直在 DOM，E2E 依賴這點取得隱藏面板中的 testid（`ui/ResultView.tsx:1-5, 128-139`）。

### 8.3 data-testid 清單與使用它的測試檔
靜態／樣板鍵 97 個（與 `scripts/check-testids.mjs` 的「now 97」一致）；另有 14 個動態 id 由 `testId` prop 傳入（`fg-local-details`、`fg-competing-hypotheses`、`fg-group-list`、`fg-other-ir`、`fg-env-h1`、`fg-env-c13`、`fg-env-ms`、`diagnostic-matrix/-evidence/-consensus/-uncertainty`、`card-/footer-/h1-nmrshiftdb2-notice`）。定義處與測試引用處（「—」＝在 `tests/`、`src/**/*.test.*` 中沒有搜尋到該字串）。清單用指令程式掃描產生（比對字串包含，非 AST）；`*` 表動態後綴。

**頁面骨架／分析控制（`App.tsx`、`ui/ResultView.tsx`）**
| testid | 定義 | 引用測試 |
|---|---|---|
| result-fixed-zone | `App.tsx:1708` | — |
| analysis-control | `ResultView.tsx:107` | e2e 13 個 spec 檔（除 `ir-piecewise-calibration`、`spectrum-tags` 外全部） |
| analysis-cancel | `ResultView.tsx:112` | `e2e/result-tabs`、`e2e/six-step-reasoning` |
| analysis-progress | `ResultView.tsx:117` | `e2e/result-tabs`、`e2e/six-step-reasoning` |
| result-tab-* | `ResultView.tsx:52` | `e2e/result-detail-tabs` |
| result-panel-* | `ResultView.tsx:133` | `e2e/helpers/ui`、`e2e/result-detail-tabs`、`e2e/result-tabs` |

**第 2 頁校正（`App.tsx`、`components/*`）**
| testid | 定義 | 引用測試 |
|---|---|---|
| piecewise-toggle | `App.tsx:2551` | `e2e/ir-piecewise-calibration` |
| two-point-linearity-hint | `App.tsx:2872` | `e2e/ir-piecewise-calibration` |
| linearity-warning | `App.tsx:2882` | `e2e/ir-piecewise-calibration` |
| piecewise-calibration / piecewise-error / piecewise-inferred-knots | `PiecewiseCalibrationControls.tsx:23, 48, 46` | `e2e/ir-piecewise-calibration` |
| calibration-check | `CalibrationCheckTable.tsx:8` | `e2e/ir-piecewise-calibration` |
| ir-calibration-panel | `IRCalibrationTools.tsx:26` | `e2e/ir-original-baseline`、`e2e/result-detail-tabs` |
| ir-draft-status | `IRCalibrationTools.tsx:37` | `e2e/ir-original-baseline`、`e2e/v11-baseline` |
| ir-baseline-line | `IRCalibrationTools.tsx:48` | `e2e/ir-original-baseline` |
| ir-baseline-overlay / ir-preview-features | `IRCalibrationTools.tsx:47, 40` | — |

**第 1 頁標記清單**
| testid | 定義 | 引用測試 |
|---|---|---|
| observation-row | `PeakObservationTable.tsx:56` | `e2e/evidence-guided-ui`、`e2e/helpers/ui`、`e2e/ir-original-baseline`、`e2e/observation-editing` |
| observation-table / ir-relative-intensity | `PeakObservationTable.tsx:50, 67` | — |
| mass-experiment-conditions | `MassExperimentConditions.tsx:5` | `e2e/evidence-guided-ui` |

**第 3 頁結果各分頁**
| testid | 定義 | 引用測試 |
|---|---|---|
| data-check | `DataCheckBar.tsx:23` | `e2e/result-tabs`、`tests/ui/conclusion.test.ts` |
| data-check-detail | `DataCheckBar.tsx:61` | `e2e/result-tabs` |
| data-check-note-* | `DataCheckBar.tsx:34` | — |
| ir-analysis-version | `DataCheckBar.tsx:41` | `e2e/ir-original-baseline` |
| top-warning / conclusion-block | `PredictionTab.tsx:40, 56` | `e2e/result-tabs` |
| generation-status | `PredictionTab.tsx:82` | `e2e/explicit-analysis`、`e2e/result-tabs`、`e2e/six-step-reasoning` |
| evidence-method-note / constraint-summary | `PredictionTab.tsx:62, 88` | — |
| conclusion-card / compact-candidate | `ConclusionCard.tsx:40, 85` | `e2e/result-tabs` |
| candidate-source | `ConclusionCard.tsx:55, 108` | `e2e/composition-panel-v12`、`e2e/composition-panel`、`e2e/result-tabs` |
| candidate-evidence | `CandidateEvidence.tsx:65` | `e2e/result-tabs` |
| candidate-evidence-summary / -table / candidate-parsimony-note | `CandidateEvidence.tsx:67, 76, 82` | — |
| six-step-reasoning / reasoning-step-* / local-structure-plan / candidate-reasoning / candidate-v12-assembly | `ReasoningPanel.tsx:10, 12, 13, 21, 21` | `e2e/result-tabs`、`e2e/six-step-reasoning`、`e2e/composition-panel-v12`（後兩者） |
| molecular-depiction | `StructureRenderer2D.tsx:8` | `e2e/result-tabs`、`e2e/six-step-reasoning` |
| fg-group / fg-hidden-groups | `FunctionalGroupTab.tsx:66, 222` | `e2e/helpers/ui`、`e2e/result-detail-tabs`、`tests/ui/resultTabsRender.test.ts` |
| fg-local-structures | `FunctionalGroupTab.tsx:138` | `tests/ui/resultTabsRender.test.ts` |
| fg-group-list（動態） | `FunctionalGroupTab.tsx:220` | `e2e/result-detail-tabs`、`tests/ui/resultTabsRender.test.ts` |
| fg-evidence / fg-block-note / fg-environments / fg-local-note / local-structure-hypotheses | `FunctionalGroupTab.tsx:203, 210, 245, 148, 202` | — |
| fg-local-details / fg-competing-hypotheses / fg-other-ir / fg-env-h1 / fg-env-c13 / fg-env-ms（動態） | `FunctionalGroupTab.tsx:149, 169, 231, 248, 255, 265` | — |
| input-summary / input-summary-* / input-peaks-* | `InputSummaryTab.tsx:46, 59, 77` | `e2e/result-detail-tabs` |
| diagnostic-summary | `DiagnosisTab.tsx:81` | `e2e/experiment-flag`、`tests/v14/v141ExperimentFlags.test.ts`、`tests/v14/v142ExperimentFlags.test.ts` |
| diagnostic-preview | `DiagnosisTab.tsx:92` | `e2e/experiment-flag`、`e2e/result-detail-tabs`、`tests/ui/resultTabsRender.test.ts` |
| diagnostic-copy-feedback | `DiagnosisTab.tsx:89` | `e2e/result-detail-tabs` |
| diagnostic-export、diagnostic-matrix/-evidence/-consensus/-uncertainty（動態） | `DiagnosisTab.tsx:96, 45` | — |
| composition-*（共 31 個，含 composition-panel、-summary、-hypotheses、-inventory*、-search-cell、-round 等） | `CompositionPanel.tsx:7-116` | `e2e/composition-panel`、`-v12`、`-v121`、`e2e/result-tabs`、`e2e/result-detail-tabs`；部分另被 `tests/ui/resultTabsRender.test.ts`、`tests/v12/v121FlagGolden.test.ts` 引用 |
| zero-candidate-explanation / -headline / -blocked / -blocked-empty | `App.tsx:954-957` | `e2e/composition-panel-v12` |
| zero-candidate-suggestions / -unfinished | `App.tsx:958-959` | — |
| site-footer | `Nmrshiftdb2Notice.tsx:23` | `tests/ui/nmrshiftdb2Notice.test.ts` |
| card-/footer-/h1-nmrshiftdb2-notice（動態） | `Nmrshiftdb2Notice.tsx`（傳入 `testId`） | `tests/ui/nmrshiftdb2Notice.test.ts`、`nmrshiftdb2NoticeCard.test.ts`（以預設 id `nmrshiftdb2-notice` 比對） |

（`composition-*` 完整 31 個鍵與逐檔使用情形可用 `node scripts/check-testids.mjs` 與本節所述方法重現；本報告不逐一展開。）

### 8.4 不依賴版面的測試（供對照，不受改版影響）
引擎／科學測試（`tests/*.test.ts`、`tests/v12/`、`tests/v14/`、`src/engines/__tests__/`）直接呼叫 `SpectrumParser`／`WorkbenchOrchestrator`，不碰 DOM；`tests/ui/*.test.ts` 其餘 10 個檔測純函式（`calibrationStatus`、`dataCheck`、`conclusion`、`format`、`evidenceMerge`…）。這些會受「函式輸出的繁中字串」影響，但不受版面影響。

---

## 9. 各頁面主要元件與檔案大小

### 9.1 `src/App.tsx`（167,906 B，3,236 行）包含的頁面與區塊
| 行號 | 內容 |
|---|---|
| 1–76 | import（含 18 個 UI／引擎模組、lucide 圖示） |
| 78–106 | `PrimaryAppMode`、`ModeAPageId`、`ExtendedModality`、歷史紀錄型別 |
| 108–185 | `ALL_EXTENDED_MODALITIES`：六種模態的標題、單位、方向、軸說明 |
| 187–335 | `App()` 開頭：頁面狀態、光譜狀態、Mode B 狀態、第 1 頁標記狀態、第 2 頁校正狀態、`autoDetectOnUpload`、`resultTab`、歷史 |
| 337–441 | 取得／更新光譜、`handleSelectModality`（同時預填校正輸入） |
| 446–575 | 校正預覽 `useMemo`（兩點／分段／檢查表） |
| 580–665 | 分析輸入組裝（`extraChemicalInput`）、分析狀態、`handleStartAnalysis` |
| 671–975 | Mode B 處理器、`orchestrationState`、證據摘要、資料檢查、輸入摘要、診斷摘要、候選卡片資料、零候選說明節點（含 `data-testid` 的 JSX） |
| 977–1366 | 事件處理：重置、建空白工作表、上傳、自動尋峰、點圖／點曲線標記、拖曳、表單新增、IR 設定套用、更新／刪除／清空標記、溶劑切換 |
| 1369–1466 | `handleApplyCalibration`（分段／三點／兩點） |
| 1468–1702 | 標題列（logo、五個模式按鈕 1504–1594、Mode A 三頁步驟列＋統計膠囊 1599–1701） |
| 1707–1741 | 第 3 頁固定區（資料檢查列、分析列、分頁標籤） |
| 1746–3221 | `<main>`：Mode A（1751–3099）、Mode B（3104–3115）、專案資訊（3120）、歷史（3125–3175）、設定（3180–3219） |
| 1753–1836 | Mode A 共用頂列：證據中心、重置、狀態訊息 |
| 1841–2239 | **第 1 頁**：六槽上傳列（1871–1954）、標記控制／溶劑／頻率／¹³C 實驗型態（1962–2046）、`SpectrumViewer`（2050–2061）、右欄標記清單＋表單（2065–2204）、空狀態（2206–2237） |
| 2244–3031 | **第 2 頁**：前後頁按鈕與提醒（2247–2277）、模態晶片（2280–2320）、校正訊息（2322–2343）、數值檔說明＋檢視器（2346–2381）、圖片校正工作區（2384–3017；左：`SpectrumViewer` 校正模式 2387–2524、右：校正表單與預覽表 2528–3016）、空狀態（3019–3029） |
| 3036–3097 | **第 3 頁**：`<h1 sr-only>`、`ResultPanels` 5 個分頁面板 |
| 3224–3231 | 頁尾 `SiteFooter`、`ReportExportModal` |

### 9.2 其他檔案大小（`src/components`、`src/ui`、樣式、worker）
| 檔案 | 大小 | 行數 | 角色 |
|---|---:|---:|---|
| `components/SpectrumViewer.tsx` | 50,552 B | 1,239 | 光譜／原圖檢視器（SVG）；點圖標記、點圖校正、拖曳、IR 基線疊圖、portal 面板 |
| `components/StructureSpectrumValidationPage.tsx` | 22,948 B | 487 | Mode B 整頁 |
| `ui/FunctionalGroupTab.tsx` | 20,849 B | 285 | 結果分頁①「圖譜官能基」 |
| `components/CompositionPanel.tsx` | 14,038 B | 135 | 結果分頁③「分子式與搜尋」 |
| `theme-light.css` | 11,785 B | 240 | 自動產生的淺色色表 |
| `ui/DiagnosisTab.tsx` | 11,412 B | 163 | 結果分頁⑤「診斷」 |
| `components/ReportExportModal.tsx` | 10,798 B | 246 | 報告匯出視窗 |
| `components/PeakObservationTable.tsx` | 8,666 B | 76 | 第 1 頁右欄標記清單 |
| `components/IRCalibrationTools.tsx` | 8,092 B | 60 | IR 五點基線面板與疊圖把手 |
| `ui/CandidateEvidence.tsx` | 7,656 B | 118 | 候選證據表 |
| `ui/ResultView.tsx` | 6,897 B | 139 | 分析列、分頁標籤、分頁面板殼 |
| `ui/InputSummaryTab.tsx` | 6,338 B | 112 | 結果分頁④「輸入與校正」 |
| `ui/ConclusionCard.tsx` | 6,213 B | 124 | 預測結構結論卡 |
| `ui/PredictionTab.tsx` | 5,432 B | 100 | 結果分頁②「預測結構」 |
| `ui/DataCheckBar.tsx` | 4,849 B | 86 | 資料檢查列 |
| `index.css` | 4,222 B | 141 | 全域樣式與 `--sr-*` 變數 |
| `components/PiecewiseCalibrationControls.tsx` | 4,063 B | 50 | 分段校正 C/D/E 控制 |
| `components/MassExperimentConditions.tsx` | 3,975 B | 16 | MS 實驗條件 |
| `components/ReasoningPanel.tsx` | 3,500 B | 22 | 六步推理過程卡 |
| `components/StructureRenderer2D.tsx` | 2,043 B | 14 | 分子 2D 圖 |
| `components/CalibrationCheckTable.tsx` | 1,646 B | 20 | 校正點檢查表 |
| `ui/Nmrshiftdb2Notice.tsx` | 1,486 B | 27 | 授權聲明與頁尾 |
| `ui/ShowMore.tsx` | 1,433 B | 33 | 清單收合 |
| `main.tsx` | 614 B | 10 | 入口（先 `await initializeRDKit()` 才 render，`main.tsx:9`） |
| `workers/modeA.worker.ts`、`engines/analysisSession.ts` | 1,506 B、3,781 B | — | 分析在 Web Worker 執行（`App.tsx:18, 647`） |

- 說明：`App.tsx` 與 `SpectrumViewer.tsx` 合計約 218 KB，是介面改版最集中的兩個檔案；`components/` 與 `ui/` 的 22 個檔案合計約 220 KB。多數 `ui/`、`components/` 小檔的程式風格為單行長式（例：`IRCalibrationTools.tsx`、`PeakObservationTable.tsx` 單行可超過 300 字元），但檔案行數少。
- `App.tsx` 內的元件封裝：除 `App` 本身外，**未查到**在 `App.tsx` 內定義的其他 React 元件（`^(export )?(default )?(function|const) [A-Z]` 只命中 `ALL_EXTENDED_MODALITIES` 與 `App`，`App.tsx:108, 187`）。三頁的全部 JSX 都在 `App` 的 return 內。

---

## 附：我查證時的限制與未驗證項目
1. 沒有執行 App 與任何測試；所有行為描述都是讀程式碼推得。標「推測」者另有說明。
2. §8.3 的 testid 引用關係用字串包含比對，可能漏掉用變數組字串的引用，也可能把子字串誤判為引用（我已用定義處抽樣核對）。
3. 沒有讀 `SpecReader\benchmark\`，也沒有讀 `scripts/benchmark/` 內容；`tests/benchmarkHarness.test.ts` 與 `package.json` 的 `benchmark` 腳本只在清單層面出現，未開啟。
4. `notes/v1.4.2/KNOWN_LIMITS.md` 僅用來確認 IR 限制的出處（第 10、13–15 節）；其餘科學引擎限制與介面改版無關，未納入。
