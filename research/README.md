# research/：研究與預覽素材

這個資料夾放的是畫風研究和技術預覽，**不是正式素材**。它不受 `assets/manifest.json` 和 V-ASSET 檢查的約束，也不會出現在正式頁面上。

| 資料夾 | 內容 |
|---|---|
| `study/` | 10 張原創畫風研究圖（直式掛軸），附 `manifest.json`（生成用的提示詞）和對照頁。入選與候補見 `docs/spec.md` §5.1 |
| `scroll/` | 原創城河橫卷草圖，北宋風俗長卷風格，2172×724 |
| `preview/` | 零依賴的皮影關節預覽頁：風場、樹木擺動、雁群、雲霧、水紋，可以切換顯示關節、調整速度和風力 |

觀看方式：在 repo 根目錄執行 `node tools/preview-serve.mjs . 5178`，然後開啟：

- 畫風對照頁：<http://127.0.0.1:5178/research/study/>
- 皮影預覽頁：<http://127.0.0.1:5178/research/preview/>

正式素材要依這裡挑定的畫風**重新生成**：分層、提高解析度、經過審核，並登記在 `assets/manifest.json`。

注意：`study/manifest.json` 是研究用的紀錄，欄位是 `file, style, prompt, size, generated_at`，和正式的 `assets/manifest.json`（`path, source, reviewer, date`）格式不同。正式素材一律用後者的格式。
