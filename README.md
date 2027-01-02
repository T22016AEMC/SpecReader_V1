# SpecReader_V1

目前版本 **V1.1**，公開桌面網站：[SpecReader](https://specreader-v1.onrender.com)。原始像素 IR、幾何鏡像、五點基線、通用 NMR 全域匹配及有界分子圖生成已接入；科學準確度尚待實測驗收。

本輪交付：[變更](V1_1_CHANGELOG.md)、[架構](V1_1_SCIENTIFIC_ARCHITECTURE.md)、[IR／基線](V1_1_IR_IMAGE_AND_BASELINE.md)、[開源來源](V1_1_OPEN_SOURCE_REFERENCES.md)、[部署／工程檢查](V1_1_DEPLOYMENT.md)、[已知限制](V1_1_KNOWN_LIMITATIONS.md)。後文 V1 紀錄保留為原版本基準。

v1.1.4（P0）新增：[變更](V1_1_4_CHANGELOG.md)、[Mode A 路徑地圖](docs/MODE_A_PATH_MAP.md)、[基準評測格式](docs/BENCHMARK_FORMAT.md)。

以 V0 為基礎逐階段升級的桌面光譜工作台，保留 React／TypeScript／Vite／Express、Mode A／Mode B、六模態獨立輸入與選填分子式。科學評分屬可解釋的相容性分數，尚未實測校準為結構正確機率。

## 執行

需要 Node.js 24、pnpm 11.25.0。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm typecheck
pnpm test
pnpm build
NODE_ENV=production pnpm start
pnpm test:e2e
pnpm test:rank-regression   # 發佈前名次回歸（約 4.5 分鐘，不在 pnpm test 裡；何時跑、結果有變怎麼辦：docs/RANK_REGRESSION.md）
```

Windows PowerShell 正式啟動：先設定 `$env:NODE_ENV='production'`，再執行 `pnpm start`。E2E 自動啟動正式伺服器並使用已安裝的桌面 Chrome。部署驗證可設定 `E2E_BASE_URL` 為實際 HTTPS 網址。

`node scripts/check-phase.mjs <階段名稱>` 依序執行資源準備、嚴格 TypeScript、Vitest、前端與伺服器正式建置；結果寫入 `validation/`。

## 環境設定

請參考 `.env.example`。`GEMINI_API_KEY` 是選填的伺服器環境變數，僅供外部圖片／AI 功能；本地科學引擎及數值分析不需要密鑰。不要提交 `.env` 或密鑰。

`GET /api/health` 提供健康檢查。Render 使用獨立服務，設定 `NODE_ENV=production`，啟動 `node dist/server.mjs`；自動使用 `PORT` 並綁定 `0.0.0.0`。

## RDKit

使用官方 `@rdkit/rdkit`，BSD-3-Clause 授權。建置時從已鎖定的依賴複製 JS／WASM 至本地靜態資源，無需第三方 CDN；生成資源不提交 Git。RDKit 驗證與 canonical SMILES 已接入分子圖入口，內建圖模型保留化學環境判讀。載入失敗時會標明解析器限制。

## 開發狀態

公開桌面網站：[SpecReader_V1](https://specreader-v1.onrender.com)。正式部署與驗收狀態以 `validation/public-deployment.json`／`public-smoke.json` 為準，健康檢查回傳實際部署 revision。

請參閱 `V1_CHANGELOG.md`、`V1_SCIENTIFIC_REFERENCES.md`、`V1_VALIDATION_REPORT.md`、`V1_DEPLOYMENT.md`、`V1_KNOWN_LIMITATIONS.md` 與 `docs/DEVELOPMENT_PROGRESS.md`。工程通過不代表六模態實測準確率已完成驗證。

四份 NIST 公開實測 IR 的有限配對結果／來源／雜湊保存在 `validation/`，原始資料不再散布。`pnpm test:measured` 可用本機資料快取重現；完整條件與原 V0 路徑見驗證報告。本專案程式碼採 Apache-2.0（見 `LICENSE`）；由 nmrshiftdb2 衍生的資料（`src/engines/scientificEngines/c13Table.ts`、`src/engines/scientificEngines/c13AromaticTable.ts`、`tests/compound-sweep/carbonLines.ts`、`tests/fixtures/v140/nmrshiftdb2/`）只依 nmrshiftdb2 Database License 提供；第三方授權見 `THIRD_PARTY_NOTICES.md`。
