# 1.4.4 第 4 站報告：版面簡化與上線前總驗證

分支 `ui-auto`（接在第 3 站 `530dd93` 之後）。沒有 push、沒有開 PR、版本號仍是 1.4.3。**沒有上線。**
所有截圖與測試圖都是程式合成的（整合測試的畫圖工具在瀏覽器內畫），沒有讀 `SpecReader\benchmark\`，沒有用任何真實圖譜。專案沒有 `.codegraph/`，沒有用 CodeGraph。
「專案文件 86、87、88、89」不在倉庫內，我只照你貼的任務單做。

## 1. 結果摘要

| 項目 | 結果 |
|---|---|
| 1 第 1 頁三欄版面 | 完成（≥1280 px：左 280／中／右 380；< 1024 px 上下堆疊） |
| 2 校正列與第 2 頁收合 | 完成 |
| 3 第 2、3 頁證據中心一行摘要 | 完成（輸入框留在 DOM，見第 4 節的做法） |
| 4 紙色 | 完成（繪圖區卡片色；分子圖透明底） |
| 5a 「自動尋峰」按鈕 | 完成，採用**精確比對**那一種（第 5 節） |
| 5b 自動標記超過 20 個的琥珀提示 | 完成，單元測試 20 個不提示、21 個提示 |
| 6 小螢幕 | 完成（< 1024 px 堆疊且峰表收合；< 640 px 步驟列只顯示 1／2／3 與目前頁名） |
| 7 操作步數 | 完成（第 6 節）：不必切到第 2 頁，只切 1 次頁 |
| 型別檢查 | `tsc --noEmit` 無錯誤 |
| `check-testids` | baseline 65、現在 147，**missing 0** |
| build | 成功 |
| E2E | 見第 8.3 節 |
| 全套 vitest | 見第 8.1 節（**有 3 個重型案例在整批平行執行時逾時，單獨跑都過**，需要你知道） |
| paperContrast | 308 個全過（新增 33 個） |

## 2. 改了哪些檔

**分析引擎：沒有動。** `git diff --stat` 內 `src/engines/` 只有零行差異。`src/ui/dataCheck.ts` 是「資料檢查」的顯示層，不是評分；5b 只新增一條提示，不改門檻、不刪標記。

| 檔案 | 改動 |
|---|---|
| `src/App.tsx` | 第 1 頁改三欄（左：總上傳區、「上傳時啟用自動讀譜尋峰」、六槽直式清單、證據中心卡片；中：座標校正列＋既有控制列＋檢視器；右：峰表）；頁面右上：「說明」、最新一則狀態訊息（可關閉）、兩顆前往按鈕；`renderCalibrationBar()`；第 2 頁「說明」區塊、手動校正表單包進 `manual-calibration`（自動校正成功時收合）；第 2、3 頁證據中心改一行摘要；步驟列在 < 640 px 的顯示；「自動尋峰」按鈕（5a）；狀態訊息中的按鈕名稱同步；標題列在 < 640 px 時換行（模式列移到第二行並可橫向捲動；390 px 寬時原本模式列被切掉一半，規格沒提到，見第 9 節） |
| `src/ui/layoutParts.tsx`（新） | `ExplainBlock`（說明）、`StatusLine`（可關閉的最新訊息）、`EvidenceCenter`（卡片版與一行摘要版） |
| `src/components/BulkUploadZone.tsx` | `compact`：有檔案後縮成一行「＋再加入圖譜」（說明句留在頁面，視覺隱藏；沒有 input 元素的做法不變） |
| `src/components/PeakObservationTable.tsx` | 每個峰一行：小標籤、位置、積分／強度、峰形／多重性、刪除、明細；欄位標題改成列表上方的一行（原本每列各有說明字）；明細還是同一個 `<details>`，展開時佔滿下一行 |
| `src/components/AutoCalibrationPanel.tsx` | 加「改用手動校正」按鈕（只在手動表單收合時出現） |
| `src/components/SpectrumViewer.tsx` | 圖例收成「圖例」按鈕（內容與底部那句操作提示都在被收起的區塊內）；數值圖繪圖區加底色矩形 `var(--sr-plot-bg)`（`data-testid="plot-area-bg"`） |
| `src/components/StructureRenderer2D.tsx` | 分子圖外框底色改 `var(--sr-structure-bg)`（紙色主題＝透明，其他主題仍是白色） |
| `src/index.css` | 新增 `--sr-plot-bg`（預設透明；紙色 `#FAF7F0`）與 `--sr-structure-bg`（預設白；紙色透明） |
| `src/ui/dataCheck.ts`、`src/ui/DataCheckBar.tsx` | 5b：新增 `auto-peaks-excess` 提示（`AUTO_PEAK_EXCESS_LIMIT = 20`），琥珀色；是「自動提示行」，不進一行摘要、不影響 `worst`，但計入 `warnCount`（見第 9 節） |
| `tests/ui/dataCheckAutoExcess.test.ts`（新） | 8 個：20 個不提示、21 個提示、其他規則 |
| `tests/ui/layoutParts.test.ts`（新） | 8 個：摘要文字、輸入框仍在頁面、說明區塊隱藏但在 DOM、狀態列、上傳區縮成一行 |
| `tests/ui/paperContrast.test.ts` | 新增 33 個（第 8.4 節） |
| `tests/e2e/layout-station4.spec.ts`（新） | 3 個：三欄版面與各收合元素、最短路徑步數、390×844；同時產生截圖與 `steps.json` |
| `tests/e2e/auto-marks-station3.spec.ts` | **1 行斷言**，見第 3 節 |
| `notes/ui_auto/station4/` | 4 張截圖＋`steps.json` |

## 3. E2E 有改的地方（逐條）

**選擇器：0 處。** 既有 42 個 E2E 在版面改動後，只有 2 個一開始失敗，原因都是我新加的 DOM 層級，我改的是程式，不是測試：
- `spectrum-tags.spec.ts:9`（讀每個槽「第一個 `button span` 的文字」）：我先用了一層包裝 span，改成 grid，第一個 span 還是種類標籤。
- `result-tabs.spec.ts:19`（步驟列按鈕的 `textContent` 要以「第 N 頁」開頭）：我先在前面放了數字 span，改成「第 」「N」「 頁」三段，`textContent` 仍是「第 N 頁」，< 640 px 時只有 N 看得見。

**斷言：1 處（與你的硬規則有衝突，請判斷）。** `tests/e2e/auto-marks-station3.spec.ts:57`（第 3 站我自己新增的測試）：
- 改前：`await expect(page.getByTestId('auto-peaks-rerun')).toHaveText('重新自動標峰');`（註解說無障礙名稱仍是「自動尋峰」）
- 改後：`await expect(page.getByTestId('auto-peaks-rerun')).toHaveText('自動尋峰');`
- 原因：5a 查證結果是精確比對，指示是「兩者都維持『自動尋峰』」，可見文字就必須改回「自動尋峰」，與這條斷言正面衝突。硬規則寫「文字比對失敗一律改程式、不得改斷言」，但 5a 又明確要求這顆按鈕的文字，兩條無法同時成立。我依 5a（較具體、且是文件 89 的決定）處理並在這裡列出；若你要保留「重新自動標峰」可見文字，反過來就得改 `ir-original-baseline.spec.ts` 的找法，那就是另一個決定了。

## 4. 規格沒寫到、我做了的判斷

1. **第 2、3 頁輸入框「可隱藏」的做法。** 多支 E2E 在第 3 頁直接 `getByLabel('分子式（選填）').fill(...)`，而 Playwright 的 `fill` 要元素「可見」，`display:none` 會卡到逾時。所以收合時輸入框是**視覺隱藏**（`sr-only`），**取得鍵盤焦點時自己展開**；按「編輯」也能展開。好處是鍵盤、螢幕報讀都找得到。已用 E2E 驗證（`layout-station4`）：收合時兩個輸入框各 1 個在頁面內；按「編輯」後可見。
2. **1024–1279 px 的版面**（規格只寫 ≥1280 與 < 1024）：用兩欄（左 260 px＋中），峰表放在下方整列；≥1280 才是三欄。
3. 第 1 頁「說明」區塊內，除了原有那句，我另外加了兩句（自動／手動標記顏色與標籤、自動校正可直接在第 1 頁確認）。新文字都是台灣繁體中文；你若不要可整段拿掉。
4. 座標校正列對數值檔（座標來自檔案）只顯示「座標來自檔案，不需圖片校正」，沒有按鈕。
5. 峰表欄位標題：原本每列都有「波數」「δ」「積分」說明字，一行放不下，改成列表上方一行標題（列內仍有 `title` 與 `aria-label`）。

## 5. 5a：「自動尋峰」按鈕採用哪一種

查 `tests/e2e/ir-original-baseline.spec.ts:23`：`page.getByRole('button',{name:'自動尋峰',exact:true})`。**精確比對**（`exact:true`），所以「重新自動標峰」找不到它。
採用：可見文字與無障礙名稱**都是「自動尋峰」**（拿掉原本不同的 `aria-label`，名稱就由內容產生），另加 `title`：「重新產生自動標記（保留手動標記與你編輯過的標記；刪除過的不會補回）」。狀態訊息裡提到這顆按鈕的那句也同步改成「自動尋峰」。

## 6. 操作步數對照（第 7 項）

量法：`tests/e2e/layout-station4.spec.ts` 第 2 個測試，真實建置版、真的 tesseract；合成 IR 圖（`synthetic_IR.png`）與 ¹H 圖（`synthetic_1HNMR_CDCl3_400MHz.png`）；原始紀錄在 `notes/ui_auto/station4/steps.json`。計「使用者動作」：一次點擊、一次拖放、一次手填。

| | 舊流程（FACT_REPORT §1.1，兩張圖都校正） | 新流程（實測，自動校正成功） |
|---|---|---|
| 放入兩張圖 | 4（兩次「＋加入」各＋選檔） | **1**（一次拖放兩張） |
| 標記 | IR 要先校正才能「自動尋峰」；¹H 建議峰要自己逐列補多重性與積分（不計） | 0（自動標記，等校正完成就出現） |
| 切到第 2 頁校正 | 切頁 1；IR 兩點校正 5（點 A、填 A、點 B、填 B、套用）；切到 ¹H 1＋校正 5 | **0**（不必去第 2 頁） |
| 確認校正（可選） | — | 2（IR、¹H 各 1）；因為按鈕作用在目前檢視的圖，要多點 2 次切換檢視 |
| 返回第 1 頁、按自動尋峰、選 IR 槽 | 3（切頁 2） | 0 |
| 前往第 3 頁 | 1（切頁 3） | 1（切頁 1） |
| 開始分析 | 1 | 1 |
| **合計動作** | **約 21**（下限，不含逐峰補多重性與積分） | **7**（含可選的確認與檢查切換）；只拖入、前往第 3 頁、開始分析則 **3** |
| **切頁次數** | **3**（1→2→1→3） | **1**（1→3），**沒有進過第 2 頁** |

目標達成：不需切到第 2 頁；流程就是拖入、檢查、確認校正（可選）、前往第 3 頁、開始分析。

## 7. 截圖（`notes/ui_auto/station4/`，合成資料）

- `page1-1440x1000.png`：第 1 頁，已載入 IR 與 ¹H、¹H 顯示中、自動校正待確認
- `page2-1440x1000.png`：第 2 頁，自動校正成功、手動表單收合
- `page3-1440x1000.png`：第 3 頁，分析完成、預測結構分頁（分子圖沒有白色方框）
- `page1-390x844.png`：390×844 第 1 頁

## 8. 驗證

### 8.1 全套 vitest（`npx vitest run --maxWorkers=4 --exclude "tests/_scratch/**"`）

- 檔數 150：**146 通過、3 失敗、1 略過**（略過的是原本就略過的 `v142Nmrshiftdb2Full`）；測試 2606：**2602 通過、3 失敗、1 略過**。
- 耗時 **5,437 秒**（約 90.6 分鐘；牆鐘 5,448 秒）。
- 3 個失敗**全是「Test timed out in 600000ms」**，不是斷言失敗，且都是引擎整條流程的排名樣本，我沒有改任何引擎檔：
  - `tests/v14/v141FlagOnSnapshot.test.ts` › `v131/CR2`
  - `tests/v14/v140Round3Snapshot.test.ts` › `v131/CR2`
  - `tests/v14/v140Calibration2Rank.test.ts` › `v121/S2`
- 單獨重跑：`v131/CR2` 38 秒與 24 秒、`v121/S2` 57 秒，都通過。三個檔案整檔單獨（`--maxWorkers=1`）重跑的結果：**3 個檔案 182 個測試全過**（35 分鐘；`v140Calibration2Rank` 單獨就要約 21 分鐘）。
- 全套跑完之後我又改了兩處只影響小螢幕的樣式（標題列、前往按鈕換行）；改完重跑 `tests/ui`、`station3Marks`、`prepareIRStation3`：18 個檔案 489 個測試全過，E2E 整套也在改完之後才跑（見 8.3）。
- 判斷：4 個 worker 同時跑重型整條流程時，單一案例拖到 730 秒以上（單獨跑 24–57 秒）。**是這台機器在平行重載下的逾時，不是程式行為變化**；但全套因此在這台機器上不是乾淨全綠，建議上線前在負載較輕時再跑一次，或把這三個案例的逾時調高（我沒有動 `testTimeout`）。

### 8.2 型別、testid、建置
`tsc --noEmit` 無錯誤；`check-testids`：baseline 65、現在 147、missing 0（新增 82 個，含 `calibration-bar*`、`page1-*`、`evidence-*`、`viewer-legend*`、`manual-calibration`、`peak-panel-*` 等）；`git diff` 逐檔比對舊有 `data-testid`，沒有任何一個被刪；六個 `input[type=file]` 的順序未動（`spectrum-tags` 仍通過）。`pnpm build`（`npm run build`）成功。

### 8.3 E2E
`npx playwright test`（`dist/server.mjs` 正式建置版，Chrome，1440×1000）：**44／44 通過**（第 3 站的 41＋本站新增 3），耗時約 8.5 分鐘。最後一次是在所有程式改完之後跑的整套；中途我跑過一次整套（42 通過、2 失敗，原因見第 3 節，已改程式）。
本站新增的 3 個（`tests/e2e/layout-station4.spec.ts`）：
1. 1440 寬三欄（左 280、右 380、三欄同高並排）、總上傳區縮成一行、六槽直式、證據卡在左欄最下、校正列在檢視器上方、圖例與說明預設隱藏但在 DOM、每個峰同高且一行、「自動尋峰」文字與 title、第 2 頁手動表單收合並可展開、證據摘要與輸入框、頁面沒有橫向溢出；
2. 最短路徑（第 6 節的步數）；
3. 390×844：上下堆疊、峰表收合只剩筆數（列仍在 DOM）、步驟列只看得到 1／2／3 與目前頁名。

### 8.4 對比（paperContrast）
`tests/ui/paperContrast.test.ts` 308 個全過（原 275＋新增 33）。新增的組合：
- 繪圖區底色 `--sr-plot-bg` ＝ 卡片色 `#FAF7F0`；座標軸字、曲線、單位字在它上面都 ≥ 4.5；
- RDKit 分子圖在紙色主題是透明、其他主題白色；
- 校正列、狀態列、說明區塊用到的「中性字（slate-100／200／300）× 四組色調底（950／900）」；
- 資料檢查列的琥珀提示字壓在綠色／藍色底上。
測試過程**找到一個既有的邊界**：`slate-400`（弱化字）在 rose（紅）色調底上是 4.43:1（< 4.5）。新版面沒有把 `slate-400` 放在色調底上，我也搜過原始碼沒有這種既有用法，所以沒改色表，只把它排除在新測試之外並在測試內註明。

## 9. 需要規劃者判斷的事項

1. **5a 與第 3 站測試的衝突**（第 3 節）：我依 5a 改了 `auto-marks-station3.spec.ts:57` 一行斷言。請確認。
2. **全套 vitest 3 個逾時**（第 8.1 節）：單獨都過；要不要調 `testTimeout` 或排在低負載時跑。
3. **第 1 頁說明裡舊的一句話可能已經過時**：「AI 自動尋峰不會寫入正式證據」。第 3 站之後，自動標記（藍色）會和手動標記一起進分析（資料檢查列也寫「分析使用 N 個峰，其中 M 個是自動偵測、未確認」）。我沒有改這句（不刪資訊），只在它後面加了說明新行為的兩句。要改寫還是刪掉這句，請你決定。
4. **「確認校正」一次只作用在目前檢視的那張圖**：兩張圖都要確認就得先各切一次檢視（第 6 節，多 2 個動作）。若要「全部確認」按鈕，這是新功能，我沒有做。
5. **圖例的圓點顏色已經過時**：圖例仍是綠／琥珀／紅／紫／灰，但第 3 站之後峰點顏色是自動（藍）／手動（赭）。這次只收合圖例，沒有改內容。
6. **資料檢查的 5b 提示會計入 `warnCount`**：所以 > 20 個自動標記時，步驟列第 3 頁會多一個 ⚠、「輸入與校正」分頁徽章會 +1，但不影響一行摘要的總等級（`worst`）。計數時不含你已標成溶劑或雜訊的峰、也不含你編輯過（算手動）的峰；已確認的自動標記仍計入。若你要「不進 ⚠ 計數」，是一行改動。
7. **自動校正的槽標籤很長**（「自動校正（讀到 8 個刻度，最大誤差 0.1 cm⁻¹），請確認」）：在 280 px 左欄會折成兩行。這串字被既有測試釘住，所以我沒有縮短，只讓它換行。
8. **標題列在 < 640 px 的處理**（規格沒提到）：390 px 寬時原本模式列被切掉一半，現在移到第二行（可橫向捲動）。只用 `max-sm:` 樣式，≥ 640 px 完全沒變。
9. 本機 `notes/ui_auto/station3/` 的 3 張截圖會被第 3 站 E2E 每次重寫；我跑完 E2E 都用 `git checkout` 還原，沒有隨本站提交。

## 10. 規劃者決定與上線前收尾（版本 1.4.4）

規劃者對第 9 節的回覆：
1. **第 9.1**：同意 `tests/e2e/auto-marks-station3.spec.ts:57` 的斷言改為「自動尋峰」。**因規格 5a（可見文字與無障礙名稱一致）而更新，經規劃者同意**；只限這一行，其他斷言沒有改。
2. **第 9.4**：「全部確認」校正按鈕本版不做，列入 CHANGELOG「已知限制／待辦」。
3. **第 9.7**：槽標籤長字串換行，接受，不改。

### 10.1 修 A：圖例圓點顏色
- 原本圖例用寫死的 Tailwind 顏色（綠／琥珀／紅／紫／灰），與第 3 站的峰標記（自動藍、手動赭）不一致。
- 新增 `PEAK_COLOR`（`src/engines/peakOrigin.ts`），內容就是第 3 站已有的 CSS 變數（`--sr-peak-auto`、`--sr-peak-user`、`--sr-peak-solvent`、`--sr-peak-noise`、`--sr-error`、`--sr-warn`），沒有新增任何色碼。`peakOriginColor`（畫在檢視器和峰表標籤上的顏色）、檢視器內畫點／畫線的顏色、圖例圓點，現在全部讀這一張表。
- 圖例改成兩條：「自動標記」（藍）、「手動標記」（赭），取代原本的「已校正／數值標記訊號」（綠）；其餘四條（像素標記、選取、溶劑、雜訊）改用與圖上相同的變數。圖例做成 `PeakLegendItems`（`src/ui/layoutParts.tsx`）。
- 測試：`tests/ui/legendColors.test.ts`（5 個）：圖例的自動／手動顏色等於 `peakOriginColor` 對自動／手動峰給的顏色；圖例每個圓點都是 `PEAK_COLOR` 的變數、沒有色碼或 Tailwind 顏色類別；檢視器原始碼沒有自己的色碼並使用 `PeakLegendItems`；變數值就是第 3 站的藍／赭。

### 10.2 修 B：第 1 頁說明與「AI 自動尋峰」的實際行為（查證）
舊句「AI 自動尋峰不會寫入正式證據」**與目前行為不符**。查證：

1. **自動標記是普通的峰，進分析時沒有任何「來源」或「是否確認」的篩選。** `src/engines/spectrumParser.ts:3711` 註解寫明「The marks are ordinary peaks … the analysis never reads [autoConfirmed]」；峰物件在 `spectrumParser.ts:3788-3799`（¹H 圖）與 `workbenchOrchestrator.ts:850-880`（`autoMarkIfEnabled`／`autoMarkPeaks`）寫入 `spectrum.peaks`。
2. **分析端只排除下列峰**：座標仍是像素（`spectralEvidenceExtractor.ts:196`；`evidenceLedger.ts:33-35` 的 `analyte()`：`pixelX !== undefined && isCalibrated !== true`）；標成溶劑／雜訊／雜質／水／TMS／偽訊號（`evidenceLedger.ts:33-35`、`spectralEvidenceExtractor.ts:195-200`）；預測峰。**來源是自動或手動不影響**；`autoConfirmed` 只用在資料檢查的計數（`ui/dataCheck.ts:123`），也不影響。
3. **不會寫入的情況**：
   - 該圖譜的「自動標峰」開關關掉：`workbenchOrchestrator.ts:850`（`autoMarkIfEnabled` 第一行 `if (spectrum.autoPeaksEnabled === false) return spectrum`）；`spectrumParser.ts:3818-3843`（`setAutoPeaksEnabled`，關閉時只留手動標記）；數值 IR 另在 `irSignalProcessing.ts:204-205`（`autoOff`、`deletedIds`、`deletedXs`）把自動偵測的峰加回來之前就擋掉。
   - 使用者刪掉的峰：不補回（`irSignalProcessing.ts:204-205`、`spectrumParser.ts:3751` 起的 `applyNmrImageAutoMarks`）。
   - 還沒校正：IR／¹H 圖要有使用者校正或自動校正（`AUTO_AXIS_OCR`）才會產生自動標記（`workbenchOrchestrator.ts:850-858`、`spectrumParser.ts:3733-3744`（¹H））；其他仍是像素的標記不進分析（上面第 2 點）。
4. **「自動校正尚未確認」的影響**：自動校正（`AUTO_AXIS_OCR`）的標記仍會換成物理座標並進分析（`irSignalProcessing.ts:191` 起的 `converted` 分支）；但 `irCalibrationTrusted`（`irSignalProcessing.ts:161-163`）只承認使用者校正，所以「缺少羰基帶」扣分（`carbonylClasses.ts:95`）與依賴它的規則在使用者確認以前不會啟用。另外「負向證據」規則的資料閘（`negativeEvidence.ts:42`）在有未確認自動峰時關閉（該子旗標預設關閉，見該檔註解）。
5. **自動估計的 ¹H 積分與多重性也進分析**（`evidenceLedger.ts:54` 讀 `p.integration`、`p.multiplicity`）；資料檢查會寫「分析使用 N 個峰，其中 M 個是自動偵測、未確認」。

新說明文字（第 1 頁「說明」，整合成一段）：

> 點圖上的峰頂或谷底標記。程式自動標的峰（藍色、標籤「自動」）和你自己標的峰（赭色、標籤「手動」）都列在右側峰表。自動標記和手動標記一樣會用在分析裡（包含自動估計的 ¹H 積分與多重性），不需要先確認，所以請逐一檢查，不對的可以刪除，刪掉的不會被補回。不會用在分析的有：你刪除的峰、你標成溶劑或雜訊的峰、關掉該圖譜「自動標峰」之後的自動標記，以及圖片上還是像素位置（尚未換成真實的 ppm 或 cm⁻¹）的標記。自動校正成功時，不必切到第 2 頁，在檢視器上方的「座標校正」列確認即可；IR 的自動校正在你確認以前，「缺少某吸收帶」這類以缺峰為依據的扣分不會啟用。

### 10.3 確認 C：`warnCount` 的影響範圍（沒有影響判定，可上線）
`warnCount` 只有這幾處讀取：`ui/dataCheck.ts` 的計算本身、`App.tsx:1998-2005`（步驟列第 3 頁的 ⚠ 與提示文字）、`App.tsx:2104`（「輸入與校正」分頁的 ⚠ 徽章，`ui/ResultView.tsx:37-39`）、`ui/DataCheckBar.tsx:23`（`data-warn-count` 屬性）。沒有任何通過／失敗判定、評分、排名或「結果完整」的判斷讀它；結論卡（`ui/conclusion.ts:37`）讀的是 `items` 內校正類項目的 `level`，不是 `warnCount`，而且 `auto-peaks-excess` 不在校正類項目之列。匯出的診斷摘要（`ui/diagnosticSummary.ts:141`）只印每項的文字，不印 `warnCount`。分析引擎的輸入（`buildIntegratedBundle` 等）完全不接收 dataCheck。

### 10.4 上線前驗證（最後一次程式改動之後）
| 項目 | 結果 |
|---|---|
| `tsc --noEmit` | 無錯誤（約 66 秒） |
| `check-testids` | baseline 65、現在 149、**missing 0** |
| `npm run build` | 成功（約 35 秒） |
| E2E（`npx playwright test`，正式建置版） | **44／44 通過**，8.3 分（527 秒） |
| 全套 vitest（`--maxWorkers=2`，未調 `testTimeout`） | 150 檔通過、1 檔略過（`v142Nmrshiftdb2Full`，原本就略過）；**2610 通過、0 失敗、1 略過**；2865 秒（約 47.8 分）；**沒有任何逾時** |
| paperContrast | 308 個全過 |
| `legendColors` | 5 個全過 |
過程備註：第一次全套 vitest 在跑到一半時被中斷，沒有結果，重跑一次才有上表數字。E2E 也有一次因為我誤開兩個重疊的執行而作廢（連接埠被佔用、`test-results` 被互相清掉），已停掉那兩個行程後重跑，上表是乾淨的單次執行。

### 10.5 上線結果
- 合併 origin/main 進 ui-auto：origin/main 只多一個合併提交（77978b2，PR #15），無衝突；合併提交 `2cf12d0`。合併後 tsc 無錯誤、check-testids missing 0、build 成功、E2E 44／44（5.2 分）。
- push `ui-auto`，PR #16（ui-auto → main），以 merge commit 合併：`0bbd10a`。
- Render 在合併後約 1.5 分鐘完成部署；`/api/health` 回傳 `{"status":"ok","version":"1.4.4","revision":"0bbd10a2…"}`（`prod-health.json`）。
- 正式站 7 步流程（合成圖）：拖入兩張圖 → 自動校正與自動標記出現 → 確認 IR 校正 → 確認 ¹H 校正 → 直接前往第 3 頁 → 開始分析 → 預測結構分頁；全部通過、沒有頁面錯誤（約 19 秒）。截圖與紀錄在本資料夾 `prod-v1.4.4-*.png`、`prod-health.json`、`prod-legend-colors.json`；後者量到正式站圖例圓點的實際顏色 rgb(46,74,110)＝自動（藍）、rgb(140,63,26)＝手動（赭），與峰表「自動」標籤的顏色 rgb(46,74,110) 相同。
- `releases\SpecReader_v1.4.4.zip`：由 `origin/main`（`0bbd10a`）的已追蹤檔案封裝，不含 `notes/`、`node_modules`、`dist`（與既有 v1.3.1 壓縮檔同樣的範圍）；內含的 `package.json` 為 1.4.4。
