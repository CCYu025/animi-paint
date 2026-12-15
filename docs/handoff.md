# 交接文件

最後更新：2026-12-14（主 session，雲端）

## 現況

- 專案：會動的中國古畫，共 6 幅（5 幅直式掛軸加 1 幅橫卷）。網頁呈現、2D，人物用皮影式關節動畫，自然動態（雲、水、樹、鳥）共用同一個風場。規格見 [spec.md](spec.md)（v0.5）。
- GitHub：`CCYu025/animi-paint`，預設分支 `main`。
- 進度：**M1a 完成**（本 PR）。引擎主體都已就緒：風場、皮影骨架、貝茲路徑、作息表、雁群、松樹擺動、雲、流水。04《孤松望雁》用程式畫的淡墨佔位圖形播放。`npm run verify` 共 15 項，約 130 秒，每次跑 3 個種子（1、42 和一個隨機種子，可以用 `VERIFY_SEED` 重現）。
- 下一期是 **M1b**：換上 04 的真素材、題款和印章，並做顧問美感審查。
- 畫風研究已合併進 `main`（PR #9）：`research/study/`（10 張研究圖和對照頁）、`research/scroll/`（城河橫卷草圖）、`research/preview/`（皮影預覽頁）。說明見 `research/README.md`。研究素材不放 `assets/`，所以不受 V-ASSET 約束。
- 本機（Windows）已裝好 Playwright 1.63.0 和 Chromium，執行時要帶 `PLAYWRIGHT_BROWSERS_PATH=0`（見 setup.md §3c）。
- **M1b 進行中**：簡報 [m1b.md](briefs/m1b.md) v2.1 已經過顧問兩次審查，核准先派第 0 輪（松樹試製）。
- 使用者 2026-12-15 決定：
  - 第一階段里程碑到 04《孤松望雁》完成為止，驗收後才開始其他畫幅；
  - 動畫維持關節組裝，不改逐幀動畫。驗收後再排「換片」（replacement parts），例如袍襬依步伐換 3 到 4 張、雁翼依相位換 3 張。理由：AI 生成的逐幀圖前後會抖動，也跟不上連續變化的風場，而且皮影戲風格本來就是需求。

## 已完成的里程碑與 PR

| PR | 內容 |
|---|---|
| #1 | 規格 v0.2（6 幅畫、皮影動畫）、M0 簡報、交接文件；工作流程規則、Codex skill、預覽伺服器搬進 repo |
| #2 | 規格 v0.3：雲、流水、樹木和共用風場 |
| #3 | 規格 v0.3.1：鳥群 |
| #4 | 規格 v0.4：重選 5 幅畫風，其餘列為候補；M1 改先做南宋邊角式（04） |
| #5 | 修正預覽伺服器 `.mjs`、`.css` 的 MIME 類型 |

| #7 | **M0 打底**：Codex 實作；L1 兩輪通過；L2 有條件通過，已修正測試缺口和 CI 小項 |
| #8 | **M1a 引擎**：簡報經顧問審查後改版；Codex 實作 2 輪，加上 4 輪修正；L1 共 5 次通過；L2 共 3 次（期末一次、複驗兩次），最後判定有條件通過 |

里程碑：M0 完成、M1a 完成（2026-12-14）。

## 環境（2026-12-14 設定）

- 雲端 session 已可用 Codex：建了個人環境 `animi-paint`，安裝了 Codex CLI，用 ChatGPT 登入，方案是 Plus，`codex exec -p claude` 冒煙測試通過。細節見 [setup.md §3b](setup.md)。
- 新增 `.claude/skills/codex/check-plan.sh`，在 Linux 和雲端確認方案。
- 雲端已預裝 Chromium 和 Playwright。在雲端做 M0 不用另外下載瀏覽器；`package.json` 要不要把 Playwright 列為開發依賴，仍然要先問使用者。

## 下一步

1. **M1b 開工前要準備的事**：
   - 使用者把 `style-study` 分支推上 GitHub；
   - 確認 V-ASSET 的 manifest 格式和 `style-study` 裡的 manifest 相容（顧問建議）；
   - 開放 Codex 生成圖像會用到的 `sdmntpr*.oaiusercontent.com` 主機，第一次派圖像任務時，看實際用到哪幾個再開。
2. 寫 M1b 簡報，由顧問（Codex astra）審查後再派工。
3. **M1b 必做：M1a 最後一次 L2 留下的檢查缺口**
   - **V-RENDER 只檢查變換矩陣，不檢查畫出來的內容**：
     - 圖層畫成透明（`globalAlpha = 0`）、對空路徑 fill，或改變繪圖函式內部的形狀大小（例如雁身橢圓放大 3 倍），都抓不到；
     - 改法：每個圖層畫完後，比對它對畫面造成的像素變化量和外框大小。換成點陣圖素材後，這也是確認素材有正確畫上的主要方法。
   - **V-RENDER 只讀第一次繪製的矩陣**：多段繪製的函式在中途改座標時抓不到。改法：每次 fill、stroke 或 drawImage 都記錄矩陣。
   - **拍翅頻率**：60 Hz 取樣時，超過 30 Hz 的拍翅會混疊成低頻。改法：用單元測試直接限制 `bird.frequency` 的上限。
   - **單一一條水紋反向**：V-WIND 抓不到（一條約佔水紋組的 4%），目前靠單元測試擋住。
4. **M1b 的美感待辦**：
   - 佔位的雁，翅膀和身體成直角，看起來像「＋」。要改成一筆帶過的「V」或打勾形；
   - 低霧現在只是把船淡化，換上素材後要重新調整強度；
   - 水面中段有一條橫貫的亮霧帶，邊緣柔和，但看起來略像條帶。
5. **M0 留下的已處理**：V-NET 加了靜態掃描和 15 秒的觀察。CI 的 actions 仍然以版本標籤固定，目前先接受。

## 角色

依 [CLAUDE.md](../CLAUDE.md)：
- 主 session（Opus）負責規格、派工和審查，不寫程式碼。
- 實作交給 Codex（備援是 Sonnet）。
- L1 驗證交給 Haiku；L2 驗證交給 Sonnet，每次換新的。
- 顧問是 Codex 的 `gpt-6.3-astra`（2026-12-14 起，使用者指定），負責方向、設計和美感審查。Codex 不能用時改用另開的 Opus。

## 待決問題

見 [spec.md §9](spec.md)。另外：
- Codex 生成圖像時需要的 `oaiusercontent.com` 主機還沒開放（見 setup.md §3b）。
- CLAUDE.md 規定大約每 3 輪由 Sonnet 抽查一次。這一期沒有另外安排，因為 L2 已經跑了 3 次。

## 進行中的討論

（無）

## 安全規則

- 在 worktree（`../<repo 名稱>-wt/<分支>`）裡工作，不碰主 checkout。
- 不執行 `git config`，commit 時用 `-c user.name/user.email`。
- 新增套件或下載任何東西之前，先問使用者。
- 生成的素材要主 session 審核，並登記在 `assets/manifest.json`。

## 接手檢查清單

1. 讀本文件和 spec.md。
2. 執行 `git worktree list`，看有哪些進行中的分支。
3. 確認 Codex 可用：`codex login status`、`bash .claude/skills/codex/check-plan.sh`。
4. 在 worktree 裡跑 `npm run verify`。
5. 向使用者用三句話重述現況，再繼續。
