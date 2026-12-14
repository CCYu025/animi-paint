# 會動的山水掛軸

目前可在六幅空白畫框之間切換，包括五幅直式掛軸與一幅橫卷。

## 啟動

使用 Node.js 22 或 24，在專案根目錄執行 `npm start`，接著瀏覽 `http://127.0.0.1:5178/`。指定其他連接埠時，可用 `npm start -- 8080`。在終端機按 `Ctrl+C` 即可停止伺服器。

## 驗證

- `npm test` 執行核心單元測試。
- `npm run verify` 依序執行單元測試（V-UNIT）與瀏覽器外部請求檢查（V-NET），結果寫入 `.verify/report.json`。兩項都通過時，結束代碼為 `0`，其餘情況為 `1`。

V-NET 使用環境預裝的 Playwright 與 Chromium。Playwright 必須可透過 Node 的模組搜尋路徑（例如 `NODE_PATH`）載入。若載入或啟動失敗，報告會記下原因並將 V-NET 判為失敗。
