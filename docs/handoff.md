# 交接文件

最後更新：2026-12-14（主 session）

## 現況

- 專案：會動的中國古畫，共 6 幅（5 幅直式掛軸加 1 幅橫卷）。網頁呈現、2D，人物用皮影式關節動畫。規格見 [spec.md](spec.md)（v0.2）。
- 進度：M0 規劃中。repo 已初始化（`main`），規格和 M0 簡報寫在 `m0-spec` 分支。
- 畫風研究在 `style-study` 分支：10 張畫風研究圖（已選出 01、02、06、09、10）、一張城河橫卷，以及皮影預覽頁。後兩者 Codex 還在做。
- 還沒有 GitHub remote。

## 已完成的里程碑與 PR

（尚無）

## 下一步

1. 請使用者同意下載 Playwright 和 Chromium（驗證時要用）。
2. 把 [M0 簡報](briefs/m0.md) 派給 Codex。
3. L1 → L2 → 開 PR → 合併。
4. 建立 GitHub repo（要先問使用者：公開還是私人）。

## 角色

依全域 CLAUDE.md：
- 主 session（Opus）負責規格、派工和審查，不寫程式碼。
- 實作交給 Codex（備援是 Sonnet）。
- L1 驗證交給 Haiku；L2 驗證交給 Sonnet，每次換新的。
- 顧問是另開的 Opus，負責美感審查。

## 待決問題

見 [spec.md §9](spec.md)。

## 進行中的討論

（無）

## 安全規則

- 在 worktree（`../20261214_animi_paint-wt/<分支>`）裡工作，不碰主 checkout。
- 不執行 `git config`，commit 時用 `-c user.name/user.email`。
- 新增套件或下載任何東西之前，先問使用者。
- 生成的素材要主 session 審核，並登記在 `assets/manifest.json`。

## 接手檢查清單

1. 讀本文件和 spec.md。
2. 執行 `git worktree list`，看有哪些進行中的分支。
3. 在 worktree 裡跑 `npm run verify`（M0 完成後才有）。
4. 向使用者用三句話重述現況，再繼續。
