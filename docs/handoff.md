# 交接文件

最後更新：2026-12-14（主 session，雲端）

## 現況

- 專案：會動的中國古畫，共 6 幅（5 幅直式掛軸加 1 幅橫卷）。網頁呈現、2D，人物用皮影式關節動畫，自然動態（雲、水、樹、鳥）共用同一個風場。規格見 [spec.md](spec.md)（v0.4）。
- GitHub：`CCYu025/animi-paint`，預設分支 `main`。
- 進度：**M0 完成**（本 PR）。有專案骨架、`tools/serve.mjs`、clock／rng／scene 核心、6 個空白畫框和切換選單、`npm run verify`（V-UNIT、V-NET），以及 GitHub Actions CI。下一期是 M1：南宋邊角式（04）。
- 畫風研究（`assets/study/` 的研究圖、城河橫卷、皮影預覽頁）原本在 `style-study` 分支，**這個分支不在 GitHub 上**，可能只在原本那台電腦的本機。要在別台電腦用到的話，先從那台推上去。

## 已完成的里程碑與 PR

| PR | 內容 |
|---|---|
| #1 | 規格 v0.2（6 幅畫、皮影動畫）、M0 簡報、交接文件；工作流程規則、Codex skill、預覽伺服器搬進 repo |
| #2 | 規格 v0.3：雲、流水、樹木和共用風場 |
| #3 | 規格 v0.3.1：鳥群 |
| #4 | 規格 v0.4：重選 5 幅畫風，其餘列為候補；M1 改先做南宋邊角式（04） |
| #5 | 修正預覽伺服器 `.mjs`、`.css` 的 MIME 類型 |

| #7 | **M0 打底**：Codex 實作；L1 兩輪通過；L2 有條件通過，已修正測試缺口和 CI 小項 |

里程碑：M0 完成（2026-12-14）。

## 環境（2026-12-14 設定）

- 雲端 session 已可用 Codex：建了個人環境 `animi-paint`，安裝了 Codex CLI，用 ChatGPT 登入，方案是 Plus，`codex exec -p claude` 冒煙測試通過。細節見 [setup.md §3b](setup.md)。
- 新增 `.claude/skills/codex/check-plan.sh`，在 Linux 和雲端確認方案。
- 雲端已預裝 Chromium 和 Playwright。在雲端做 M0 不用另外下載瀏覽器；`package.json` 要不要把 Playwright 列為開發依賴，仍然要先問使用者。

## 下一步

1. 寫 M1 簡報（南宋邊角式 04：引擎主體、風場、雲、流水、樹木擺動、皮影骨架、第一幅素材）。開工前，畫風研究圖（`style-study` 分支）最好先推上 GitHub。
2. 主 session 提出三個原創題名，讓使用者挑選（spec §9）。
3. M1 要一併處理的 M0 遺留：
   - V-NET 目前只觀察載入後約 2 秒，加上切換 6 幅畫。M1 有計時邏輯後，要延長觀察時間或加上靜態掃描（L2 用延遲 3 秒的 `sendBeacon` 繞過了檢查）。
   - CI 用的 actions 以版本標籤固定，沒有固定到 SHA，目前先接受。

## 角色

依 [CLAUDE.md](../CLAUDE.md)：
- 主 session（Opus）負責規格、派工和審查，不寫程式碼。
- 實作交給 Codex（備援是 Sonnet）。
- L1 驗證交給 Haiku；L2 驗證交給 Sonnet，每次換新的。
- 顧問是 Codex 的 `gpt-6.3-astra`（2026-12-14 起，使用者指定），負責方向、設計和美感審查。Codex 不能用時改用另開的 Opus。

## 待決問題

見 [spec.md §9](spec.md)。另外：
- Codex 生成圖像時需要的 `oaiusercontent.com` 主機還沒開放（見 setup.md §3b）。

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
