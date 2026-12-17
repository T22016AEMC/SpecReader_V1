# 1.4.4 第 1 站報告：暖米白電子紙主題與樣式整理

- 分支 `ui-auto`，起點 `954ea68`。程式提交 `702bfbf`、`447449c`；本報告為第三個提交。沒有 push、沒有開 PR、沒有改版本號（仍 1.4.3）。
- 沒有讀、沒有用 `SpecReader\benchmark\` 與使用者真實圖譜；三張截圖都用合成資料（IR 圖由腳本以 `tests/irAxisFixture.ts` 的座標軸常數與譜帶表在瀏覽器內畫出）。沒有新增依賴。專案沒有 `.codegraph/`，沒有用 CodeGraph。
- 沒有改分析引擎、評分、搜尋、門檻；沒有改任何 E2E 比對的文字、`data-testid`、DOM 結構、六個 `input[type=file]` 的順序；沒有改測試（只新增一個）。

## 1. 改了哪些檔

| 檔案 | 內容 |
|---|---|
| `scripts/gen-paper-theme.mjs`（新） | 產生器，仿 `gen-light-theme.mjs`；中性色／四組彩色／white／black 色表、`--radius-*` 上限 4px、實心填色規則 |
| `src/theme-paper.css`（新，產生檔） | `:root[data-theme="paper"]`，244 個 `--color-*` 變數＋`--radius-*`＋`--sr-solid-*`＋實心填色規則 |
| `src/index.css` | 引入 theme-paper；新增 21 個 `--sr-*` 變數（`:root` 值＝原本寫死的 hex，dark／light 外觀不變）；paper 的 `--sr-*` 值與手工補丁；無陰影、無裝飾動畫、`prefers-reduced-motion` |
| `index.html` | `data-theme="paper"`（light 主題檔與選擇器都保留，改回 `light` 即復原） |
| `src/components/SpectrumViewer.tsx`、`src/App.tsx`、`src/components/IRCalibrationTools.tsx` | 41 處 hex → `var(--sr-*)`（22／10／9）；其他 tsx 已無 hex（只剩 SMILES 的 `C#C`） |
| 20 個 tsx | `text-[10px]`／`text-[11px]` → `text-xs`（175 處）、`text-[15px]` → `text-sm`（1 處） |
| `src/ui/styles.ts`（新） | 六個共用常數 |
| `src/App.tsx` 歷史頁 | 說明文字改成「目前不會自動記錄分析紀錄。重新整理或關閉頁面後，本次輸入的光譜與分析結果不會保留。」只改這一句；已確認 `tests/`、`scripts/`、`validation/` 都沒有比對這段（只出現在 `notes/` 的紀錄文件） |
| `tests/ui/paperContrast.test.ts`（新） | 275 個斷言 |

## 2. 各項結果

**1. paper 主題**：照規格的對映表實作。彩色 600／500 取「字色與邊框」RGB 中間值（accent `#677D9A`、warning `#A4803D`…）。實心按鈕（`bg-<色>-400／500／600`、含 `bg-cyan-600/90`，以及 `hover:bg-*-400／500`）：底＝該組字色、字＝`#FAF7F0`。`.text-slate-950` 補丁改為 `#FAF7F0`；`.bg-white` 改為 `#FAF7F0`。`--sr-*` 的 paper 值全照規格；規格沒給的見第 5 節。

**2. 寫死顏色**：41 處全改。校正點 A–E 為 `--sr-calib-a…e` ＝ `#2E4A6E／#8C3F1A／#355E32／#7A4E00／#5B3E73`；`Pt A`…`Pt E` 字母標示本來就在（`SpectrumViewer` 內），沒有新增元素。

**3. 質感**
- 陰影：把 `--tw-shadow`、`--tw-inset-shadow` 設為 `0 0 #0000`，**不是** `box-shadow: none`——因為第 1 頁模式按鈕同時有 `shadow-sm ring-1`，直接 `none` 會連 ring 一起拿掉。實際用 `shadow-sm／lg／xl／2xl／inner` 共 16 處。
- 漸層：**`src` 內沒有任何漸層**（`bg-gradient*`、`bg-linear*`、`from-/via-/to-` 皆 0 筆），所以沒寫規則。
- 圓角：`--radius-*` 上限 4px；`rounded-full`（8 處，圖例圓點與膠囊）保留；裸 `rounded` 本來就是 4px。
- 動畫：`src` 內**沒有任何 `animate-*`**（pulse／bounce／spin 都 0 筆），只有 21 處 `transition`。仍寫了「paper 下關閉 `animate-pulse／bounce／ping`」與 `prefers-reduced-motion`（排除 `animate-spin`），目前是預防性規則，沒有實際對象。
- **motion 套件的使用處：沒有。** `package.json` 列 `motion` 為依賴，但 `src`、`tests`、`scripts`、`server.ts` 內沒有任何 `from 'motion…'` 的匯入（搜尋 `motion` 只命中 `promotion` 之類的字串）。沒有東西可列、沒有東西被改。
- 沒有紙紋或背景圖。（`backdrop-blur-sm` 在匯出視窗的遮罩上仍在，規格沒提到，沒動。）

**4. 字級**：已全部替換。破版檢查見第 4 節。

**5. 共用常數**（`src/ui/styles.ts`）：套用 24 處（6 個常數，6 個檔案）：

| 常數 | 套用處 |
|---|---|
| `BTN_PRIMARY` ×2 | `ui/DiagnosisTab.tsx`（複製診斷摘要）、`ui/FunctionalGroupTab.tsx`（看預測結構），字串完全相同 |
| `BTN_SECONDARY` ×6 | `ui/DiagnosisTab.tsx` 原 `BTN` 常數（5 顆按鈕）、`App.tsx`（返回第 1 頁修改訊號標記），完全相同 |
| `BTN_GHOST` ×3 | `App.tsx`、`components/CompositionPanel.tsx`（`${BTN_GHOST} mt-1.5`）、`ui/InputSummaryTab.tsx`（完全相同） |
| `CARD` ×6（不含內距，內距在呼叫處補） | `App.tsx` ×2（`p-5`）、`components/StructureSpectrumValidationPage.tsx`、`ui/InputSummaryTab.tsx`（`p-4`，原本差一個間距類別）、`ui/FunctionalGroupTab.tsx` ×2（`p-4`＋`space-y-*`，差兩個間距類別） |
| `CHIP` ×1 | `components/StructureSpectrumValidationPage.tsx`（青色小晶片）。只有 1 處；其他色（綠／琥珀／紅）與 `font-mono` 版本顏色或字型類別不同，沒有硬套 |
| `INPUT` ×8 | `App.tsx` ×6（校正點 A–C 像素與物理值）、`components/PiecewiseCalibrationControls.tsx` ×2，完全相同 |

沒套用的重複處與原因：
- `BTN_SECONDARY` 近似版：`ReportExportModal.tsx` ×3、`ui/PredictionTab.tsx`（`font-medium` 對 `font-semibold`，是字重不是間距）；`ui/InputSummaryTab.tsx` 的 `BTN`（無 `inline-flex items-center gap-1.5`、`py-1`、`font-medium`）；`ui/ConclusionCard.tsx` ×2（無 `inline-flex…`、`py-1`）。
- `BTN_PRIMARY` 近似版：`App.tsx` 1820／1861／2176／2221／2271／2337／2365、`ReportExportModal.tsx:238`、`ui/ResultView.tsx:108`：字級、字重、內距、`shadow-sm` 多個類別不同。
- `CARD` 近似版：`App.tsx` 1755／1963／2066／2281／2529、`StructureSpectrumValidationPage.tsx:130`、`ui/DiagnosisTab.tsx` 45／96：多了版面類別（`flex…`、`lg:col-span-*`、`text-xs`），不只是間距。
- `INPUT` 近似版：`App.tsx` 2138／2156（多 `text-slate-100`，是顏色）、2170（缺 `font-mono`）。
- 另有 4 處完全相同的虛線空狀態框（`App.tsx:3073`、`DiagnosisTab.tsx:79`、`FunctionalGroupTab.tsx:198`、`PredictionTab.tsx:52`），但不在六個常數之內，沒有新增常數——供規劃者決定要不要加 `EMPTY_STATE`。
- `ui/ShowMore.tsx:29` 的連結按鈕多一個 `block`（顯示類別，不是間距），沒套 `BTN_GHOST`。

**6. 歷史頁**：已改（見上表）。

## 3. 對比測試結果（`tests/ui/paperContrast.test.ts`，275 個斷言全過）

每一對都是各自一個斷言，不是平均。數值為實際計算值（WCAG 2.1 相對亮度）。

| 項目 | 對頁面 `#F3EEE3` | 對卡片 `#FAF7F0` | 對凹陷 `#EAE3D3` | 門檻 |
|---|---:|---:|---:|---|
| 主要字 `#2A2620`（slate 50／100／200） | 13.00 | 14.05 | 11.76 | ≥ 4.5 |
| 次要字 `#4F483E`（slate 300） | 7.79 | 8.43 | 7.05 | ≥ 4.5 |
| 淡字 `#6B6357`（slate 400／500） | 5.12 | 5.53 | **4.63** | ≥ 4.5 |
| 強調字 `#2E4A6E` | 7.82 | 8.46 | 7.08 | ≥ 4.5 |
| 警告字 `#7A4E00` | 6.22 | 6.73 | 5.63 | ≥ 4.5 |
| 錯誤字 `#8E2A26` | 7.23 | 7.82 | 6.55 | ≥ 4.5 |
| 成功字 `#355E32` | 6.49 | 7.01 | 5.87 | ≥ 4.5 |

| 項目 | 對比 | 門檻 |
|---|---:|---|
| 強調字對自己的淡底 `#DCE3EC` | 7.00 | ≥ 4.5 |
| 警告字對自己的淡底 `#F2E3C0` | 5.66 | ≥ 4.5 |
| 錯誤字對自己的淡底 `#F1DAD5` | 6.27 | ≥ 4.5 |
| 成功字對自己的淡底 `#DDE7D2` | 5.87 | ≥ 4.5 |
| 輸入框邊框 `#8C8169` 對卡片／頁面 | 3.32／3.60 | ≥ 3.0 |
| 實心按鈕字 `#FAF7F0` 對 accent `#2E4A6E`／warning `#7A4E00`／error `#8E2A26`／success `#355E32` | 8.46／6.73／7.82／7.01 | ≥ 4.5 |
| 同上，hover 底（深 18 %：`#263D5A／#644000／#74221F／#2B4D29`） | 10.34／8.63／9.86／8.94 | ≥ 4.5 |

測試逐色相（7＋3＋4＋3 個）個別斷言；另斷言「400…50 各色階都等於該組字色」，所以 UI 實際用到的 `text-cyan-300／200／400`、`text-amber-*` 等全部涵蓋。額外也斷言了 `--sr-*` 的文字類變數（含校正點 A–E、品牌字）對頁面與卡片 ≥ 4.5、座標軸／校正框線對頁面 ≥ 3.0，全部通過。

**實機補充檢查（不在規格內）**：我用 Playwright 在實際渲染的頁面上（第 1／2／3 頁、五個結果分頁、匯出視窗、四個頂層模式）逐一算文字與有效底色的對比。結果：
- 找到 1 處不過：`ui/DiagnosisTab.tsx:145` 的 `text-amber-300/80` 為 4.13:1（透明度後綴讓字變淡）。已在 paper 補丁把 `text-amber-300/80`、`text-amber-400/90`、`text-amber-200/90`、`text-rose-200/90` 改成滿強度的組字色，重測通過。
- 剩下僅有純裝飾的 `text-slate-600`（`App.tsx:1667` 箭頭圖示、`App.tsx:1797` 的「·」分隔符）3.56:1，沒動（規格的 600 就是 `#8C8169`）。

## 4. 驗證結果

| 項目 | 結果 |
|---|---|
| `tsc --noEmit` | 通過 |
| `vitest run tests/ui --maxWorkers=4`（排除 `tests/_scratch`） | 14 個檔、421 個測試全過（含 paperContrast 275）。**只跑了規格指定的 `tests/ui/`，沒有跑全部 vitest** |
| `node scripts/check-testids.mjs` | baseline 65 ids, now 97; **missing 0** |
| `pnpm build` | 成功 |
| E2E（`npx playwright test`，正式建置版） | 39／39 通過（全套跑了兩次：第二次是加入 `text-*/80` 補丁與歷史頁最終文字之後；之後又為 `FunctionalGroupTab` 的 `CARD` 小改動重跑 `result-detail-tabs`＋`result-tabs` 兩個 spec，8／8 通過）。沒有任何失敗，不需要判斷是否碰到 E2E 比對的東西 |
| 截圖 | `notes/ui_auto/station1/page1-ir-marks.png`（1 張合成 IR 圖＋9 個標記）、`page2-piecewise.png`（分段校正展開，A–E 五點都填）、`page3-prediction.png`（分析完成、「預測結構」分頁）；視窗 1440×1000；瀏覽器無 console 錯誤 |

**破版檢查**：自動掃描（文字被裁切、水平超出視窗、按鈕／摘要文字意外換行成兩行）覆蓋第 1／2／3 頁、五個結果分頁（`<details>` 全展開）、匯出視窗、Mode B／專案資訊／紀錄／設定，**沒有發現任何新的文字溢出或破版**（唯一命中是 `sr-only` 的視覺隱藏元素，正常）。三張截圖我也逐張看過，沒有看到擠壓或斷行。沒涵蓋的狀態：¹H／¹³C／MS 的圖片與數值、Mode B 預測完成後的畫面、選取峰值後的狀態；SVG 內的 `fontSize={10}` 是屬性不是類別，沒動。

## 5. 需要規劃者判斷的事項

1. **A–E 徽章與標記顏色不一致**：第 2 頁右欄的 A–E 徽章用 Tailwind 類別（A `bg-cyan-600`、B `bg-amber-600`、C `bg-purple-600`、D `bg-emerald-600`、E `bg-pink-600`），在 paper 下依四組用途變成 accent `#2E4A6E`／warning `#7A4E00`／accent `#2E4A6E`／success `#355E32`／error `#8E2A26`，但圖上標記是規格指定的 `#2E4A6E／#8C3F1A／#355E32／#7A4E00／#5B3E73`。只有 A 一致；B、C、D、E 的徽章色與圖上標記色都不同。要對齊需改 JSX 類別，本站不允許。
2. **`--sr-peak-user`（`#8C3F1A`）已定義但沒有任何程式使用**：目前峰值點色是依「已校正／選取／溶劑／雜訊」決定，沒有「自動 vs 使用者標」的區分；要上色得加判斷（讀 `detectionSource`），屬行為變動，沒做。`--sr-peak-auto`（`#2E4A6E`）用在非選取、非雜訊的峰柱線。
3. **規格沒給值、我自行選的**（請確認或改）：捲軸 track `#EAE3D3`／thumb `#8C8169`／hover `#6B6357`；`--sr-brand-blue`（站名後半）`#2E4A6E`（`--sr-brand-navy` 依規格 `#0b4a6f`）；溶劑峰（點與標籤）用 accent `#2E4A6E`（purple 屬強調組），與自動峰柱線同色；雜訊峰 `#6B6357`；已校正／數值標記點 success `#355E32`、未校正像素標記 warning `#7A4E00`、選取 error `#8E2A26`；校正框／預測疊圖／IR 基線預覽等其餘 `--sr-*`（`--sr-plot-frame`、`--sr-ir-*` 等）；實心按鈕 hover 為深 18 %（規格只說 600／500 取中間值，但中間值 `#677D9A` 配 `#FAF7F0` 只有 3.65，不能當實心底）。
4. **實心按鈕規則是「任何實心底的元素，字一律 `#FAF7F0`」**：包含沒有自己字色的 `ui/ResultView.tsx:108`「開始分析」按鈕（原本靠繼承，paper 下會變深字配深底）。
5. **中間值色階不能當字用**：accent／warning 的 500／600 對頁面分別只有 3.65／3.17。目前 tsx 沒有用 `text-<彩色>-500／600`（唯一的 `text-cyan-500` 在 `App.tsx:1854` 是核取方塊的強調色），但之後新增程式要避免。
6. **`bg-white`**：規格寫 white → `#2A2620`，那會讓 `StructureRenderer2D` 的分子圖框變深色底，所以只把 `bg-white` 補丁成 `#FAF7F0`（`--color-white` 變數仍是 `#2A2620`，供 `text-white` 用）。RDKit 的 SVG 自帶白底，在第 3 頁截圖可見分子圖有一塊比卡片略白的方框。
7. **`motion` 套件沒有任何匯入**，是 `package.json` 內的未使用依賴；本站依規定沒動，供規劃者決定要不要移除。
8. **`src` 內沒有漸層、沒有 `animate-*`**，對應的規格條款目前沒有作用對象（見第 2 節）。
9. 工作樹換行：用 `sed` 改字級的 tsx 檔在工作目錄變成 LF（repo 索引本來就是 LF，`autocrlf=true`），commit 內容不受影響，只會在 `git` 提示「LF will be replaced by CRLF」。
