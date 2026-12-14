# 交接文件

最後更新：2026-12-14（主 session，雲端；handoff，M1b 第 2 輪進行中）

## 現況（2026-12-14 handoff）

- 專案：會動的中國古畫，共 6 幅（5 幅直式掛軸加 1 幅橫卷）。網頁呈現、2D，人物用皮影式關節動畫，自然動態（雲、水、樹、鳥）共用同一個風場。規格見 [spec.md](spec.md)（v0.5）。
- GitHub：`CCYu025/animi-paint`，預設分支 `main`。M0、M1a 已合併（PR #7、#8）。
- **進行中：M1b**（04《孤松望雁》換真素材、題款印章、美感審查），簡報 [briefs/m1b.md](briefs/m1b.md)。工作在本機分支 `m1b`（worktree `../animi-paint-wt/m1b`），已推送到 `claude/optimistic-edison-cfy1lw`，**尚未開 PR**（第 3 輪結束才開）。
- `npm run verify`：18 項，約 3 分鐘，3 個種子（1、42、隨機；`VERIFY_SEED` 可重現）。最後一次全過（commit `5e6204d`）。

### M1b 進度
- **第 1 輪（完成）**：點陣素材管線、V-PART／V-LAYER、必見圖層（54 個）、M1a 留下的檢查缺口。L1 多次通過；L2 兩次有條件通過，條件已修。已知限制寫在簡報第 1 輪末尾。
- **第 2 輪（進行中）**，已完成：
  1. 研究圖 [study/04-a.png](study/04-a.png)（構圖與松）、[04-c.png](study/04-c.png)（崖石筆墨）；紙色維持 `#f5edda`（使用者選定）。
  2. 1:2.4 構圖：使用者選定方案 B「折枝懸壁」（[study/04-layout/](study/04-layout/)），已套進引擎（松 32 骨）。
  3. 整幅樣張 [study/04-sample/](study/04-sample/)；顧問（Codex astra）審查有條件通過，以 sample-2 為筆墨基準，意見全文 [advisor-review.md](study/04-sample/advisor-review.md)。
  4. 完整對象 [study/04-objects/](study/04-objects/)：pine v4、cliff v2、literatus v2、boat v3、far/near-ridge，主 session 審過（註記在其 manifest 的 `review`）。
  5. 拆件試做 [study/04-pilot/](study/04-pilot/)：松 `main-5/6`、`twig-4→needles-4`，文人 8 個部件，已接上引擎（`assets/p04/`），verify 全過；對照表與動畫影片已給使用者看。
- **下一步（第 2 輪剩餘）**：
  1. 主 session 審 12 張試做部件，把 `assets/manifest.json` 的 `reviewer` 從 `pending-main-session` 改成 `main-session`（V-ASSET 要仍過）。
  2. 批量拆件，照 Sonnet 試做報告的 7 條規則（見下方「批量規則」）。
  3. 第 2 輪完成標準：verify 全過、主 session 看每張素材與 4 個時間點整幅截圖（DPR 1、2）、L1 通過。
- 第 3 輪：題款「孤松望雁」與原創小朱印（顧問建議左上直款 x≈0.155、y 0.075–0.265，印 (0.155, 0.302) 邊長約 0.04，約現佔位印的一半）、美感調整、期末 L2、顧問審查、截圖給使用者 → 開 PR、CI、合併。

### 批量規則（試做得出）
1. 重疊帶用同一套 alpha 分配（±12 px 平滑權重），整棵樹用同一條厚度曲線。
2. 不要為貼合 proc 收窄厚度。
3. 補掉 pine v4 主幹兩組正圓黑樹節（pine.png 約 (280–310, 415–440) 與根部 (180–215, 860–905)）。
4. 文人腿部墊底補片縮到不超出袍邊（目前最大轉角時袍邊外露約 1 px 淡灰影）。
5. **待決**：被圖片綁定的部件 alpha 要不要改 1（現為松 0.75、人 0.92，素材因此比原圖淡）。牽動 frameState 與單元測試。
6. 每個 `needles-N`、`lateral-N` 各自切出（試做時 lateral-6/7 被剪給 proc）。
7. 關節標記寫在 PNG 的 tEXt 區塊，V-ASSET 會比對 manifest 的 anchor/tip。

### 要留意的驗證缺口（第 3 輪期末 L2 必查）
- 試做把 V-PART 的「定位標記」比對拿掉，改由 V-ASSET 比對 PNG 內嵌標記與 manifest。這擋得住 manifest 改錯，但第 1 輪 L2 證實只有畫面上的標記比對抓得到「圖內容轉 180°」這類錯誤（L5c）。批量後要恢復一種畫面層級的定位檢查，或由 L2 證明沒有漏洞。
- fixture 模式的 V-PART 改成 8 倍離屏量測（短骨標記太小），量的不是畫面上的實際合成。

### 工具狀態
- Codex（ChatGPT Plus）在 2026-12-14 約 18:30 UTC 用完額度，錯誤訊息說「8:48 PM」恢復（時區不明）。用完時照規則改派 Sonnet。
- 試做腳本：`python3 tools/p04-pilot.py`（重切、更新 manifest、重畫對照表）。
- 動畫錄影：用 `?frozen=1` 加 `window.__animi.seek(t)` 逐格截圖，再用 ffmpeg 合成（機器上有 ffmpeg）。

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

見上方「M1b 進度」的下一步。

## 角色

依 [CLAUDE.md](../CLAUDE.md)：
- 主 session（Opus）負責規格、派工和審查，不寫程式碼。
- 實作交給 Codex（備援是 Sonnet）。
- L1 驗證交給 Haiku；L2 驗證交給 Sonnet，每次換新的。
- 顧問是 Codex 的 `gpt-6.3-astra`（2026-12-14 起，使用者指定），負責方向、設計和美感審查。Codex 不能用時改用另開的 Opus。

## 待決問題

見 [spec.md §9](spec.md)。另外：
- Codex `image_gen` 在目前網路設定下可以出圖（2026-12-14 實測），`oaiusercontent.com` 主機不必另外開放。
- 素材 alpha 是否改 1（見批量規則 5）。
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
4. 在 worktree 裡跑 `npm run verify`。若 worktree 不在（換機器或容器重建），先 `git fetch origin claude/optimistic-edison-cfy1lw` 再建 worktree `../animi-paint-wt/m1b`。
5. 向使用者用三句話重述現況，再繼續。
