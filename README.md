# 會動的山水掛軸

選擇 04《孤松望雁》播放淡墨佔位動畫，其餘五幅顯示空白畫框。網址加上 `?p=04&seed=42&t=137.25&frozen=1` 可定格查看雁群與小舟。

## 啟動

使用 Node.js 22 或 24，在專案根目錄執行 `npm start`，接著瀏覽 `http://127.0.0.1:5178/`。指定其他連接埠時，可用 `npm start -- 8080`。在終端機按 `Ctrl+C` 即可停止伺服器。

## 驗證

- `npm test` 執行核心單元測試。
- `npm run verify` 執行 15 項檢查，結果寫入 `.verify/report.json`。全部通過時結束代碼為 `0`。Node 掃描使用 1、42 和一個隨機種子。可將報告 `detail.seeds` 的第三個值設為環境變數 `VERIFY_SEED` 重跑。
- `npm run perf:large` 在 2560×1440、DPR 2 量測平均幀率及繪圖耗時 P95。

瀏覽器型檢查需要環境提供 Playwright、Chromium 和本機監聽埠權限。V-NET 合併靜態網址掃描和瀏覽器請求紀錄。
