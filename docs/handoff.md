# 交接文件

最後更新：2026-12-14 18:00（主 session，handoff）

## 一句話現況

規格已定到 v0.4，畫風已選定，畫風研究圖、城河橫卷草圖和皮影預覽頁都已上傳。**還沒開始寫正式程式（M0）**，下一步是派 M0。

## 現況

- 專案：會動的中國古畫，網頁呈現、2D，共 6 幅：
  - 5 幅直式掛軸：01 北宋巨碑、02 青綠、04 南宋邊角、09 明代吳門、10 清代潑墨；
  - 1 幅城河橫卷。
- 會動的包括：人、動物、鳥群、雲、流水、樹木枝幹，全部由同一個風場帶動。人、鳥、樹都用皮影式關節動畫。
- 規格：[spec.md](spec.md) v0.4。§5.1 有 10 張的評分與候補清單。
- Repo：<https://github.com/CCYu025/animi-paint>（公開）。
- commit 作者一律用 GitHub 的 noreply 信箱 `209191500+CCYu025@users.noreply.github.com`，不要用個人信箱，因為 repo 是公開的。

## 已合併的 PR

| PR | 內容 |
|---|---|
| #1 | 規格 v0.2、M0 簡報、交接文件、專案 CLAUDE.md、Codex skill、換機設定 |
| #2 | 規格 v0.3：雲、流水、樹木、共用風場 |
| #3 | 規格 v0.3.1：空中鳥群 |
| #4 | 規格 v0.4：重選 5 幅、候補清單、M1 改為先做 04 |
| #5 | 修正預覽伺服器的 `.mjs` MIME 類型 |
| #6 | `style-study`：10 張畫風研究圖與對照頁、城河橫卷草圖、皮影預覽頁 |

## 可以直接看的東西

1. 在 repo 根目錄啟動預覽伺服器。Claude Code 可以用 `.claude/launch.json` 的 `preview` 設定，或自己執行：
   ```powershell
   node tools/preview-serve.mjs . 5178
   ```
2. 開啟以下頁面：
   - 畫風對照頁：<http://127.0.0.1:5178/assets/study/>
   - 皮影預覽頁：<http://127.0.0.1:5178/preview/>。控制列有暫停、顯示關節、速度和風力滑桿。
   - 城河橫卷草圖：`assets/scroll/scroll-01.png`

## 下一步（依序）

1. **請使用者同意下載 Playwright 和 Chromium**（約 150 MB），自動驗證要用。這件事還沒問到答案。
2. 把 [M0 簡報](briefs/m0.md) 派給 Codex。派工前先讀 `.claude/skills/codex/SKILL.md`。
3. M0 走完流程：L1（Haiku）→ L2（Sonnet）→ PR → 合併。
4. M1：第一幅 04 南宋邊角式。
   - 先生成正式素材，而且要分層：底圖、雲霧、水體遮罩、大松拆成部件、高士和漁舟。
   - 引擎可以參考 `preview/` 的做法（`rig.mjs`、`wind.mjs`、`trees.mjs`、`flock.mjs`），但要依 spec §6 重寫成可測試的 `core/` 模組。

## 未完成或待確認

| 項目 | 狀態 | 建議 |
|---|---|---|
| 皮影預覽第二輪（風、樹、雁群） | Codex 做完並自測 60 fps、0 錯誤，但在寫回報前被 handoff 中斷。主 session 在背景窗格量到 32 fps，可能是窗格在背景時被瀏覽器降速；在窗格裡畫面也看似偏右 | 在前景視窗重量一次 fps，並檢查各種視窗大小下的置中 |
| 05 米氏雲山重做 | 中斷，**原圖沒有被換掉**。manifest 裡 05 的 prompt 可能已經被改成新版、和圖不一致 | 05 是候補，不急。要用時再重生並修正 manifest |
| 預覽頁的已知問題 | 原畫上的人物還在（沒有拆層）；行人腳步偶爾滑動；角色偏小 | 在 M1 的正式素材拆層時解決 |
| 城河橫卷草圖 | 上緣沒有天空，放不下鳥群和雲；解析度只有 2172×724 | M3 時分段生成、接起來，並留出天空 |
| 互動功能 | 使用者還沒表態，目前訂為 M5 選配 | — |
| 本機主 checkout 的 `main` | 停在改信箱之前的舊 commit，和 GitHub 不一致（依規則沒有在主 checkout 做 reset） | 新電腦直接 clone，不受影響 |

## 角色

照 [CLAUDE.md](../CLAUDE.md)：
- 主 session（Opus）不寫程式；
- 實作和素材生成交給 Codex，備援是 Sonnet；
- L1 交給 Haiku，L2 交給 Sonnet；
- 顧問是另開的 Opus。

## 換電腦接手

照 [setup.md](setup.md) 設定環境，然後在 Claude Code 說「讀交接文件，繼續」。

注意：新電腦第一次執行 Codex 方案檢查（`check-plan.ps1`）時，PowerShell 的執行原則會擋下，需要使用者按一次允許。

## 安全規則

- 在 worktree（`../<repo>-wt/<分支>`）裡工作，不碰主 checkout。
- 不執行 `git config`；commit 時用 `-c user.name=CCYu025 -c user.email=209191500+CCYu025@users.noreply.github.com`。
- 新增套件或下載任何東西之前，先問使用者。
- 生成的素材要主 session 審核，並登記在 manifest。
- 原創紅線：不臨摹任何具名古畫。

## 接手檢查清單

1. 讀本文件、[spec.md](spec.md) 和 [CLAUDE.md](../CLAUDE.md)。
2. 執行 `git log --oneline -10`，確認最後一筆是合併 handoff 的 PR。
3. 啟動預覽伺服器，看一下對照頁和皮影預覽頁。
4. 用三句話向使用者重述：上次停在哪裡、已經決定什麼、現在要決定什麼（Playwright 下載）。
