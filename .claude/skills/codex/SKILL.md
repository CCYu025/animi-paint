---
name: codex
description: 把協調者（實作）工作或圖像生成派給外接的 OpenAI Codex CLI（使用者的 ChatGPT Plus 方案）。主 session 要派工寫程式、修 L1 失敗、或需要生成圖像素材時使用。Codex 不能生成影片。
---

# 派工給 Codex

Codex 是使用者 ChatGPT Plus 方案底下的 Codex CLI，已登入。它可以擔任**協調者（實作）**，也可以**生成圖像**（內建 `image_gen__imagegen`）。**它不能生成影片**，遇到影片需求要告訴使用者，不要假裝做得到。

驗證一律交給 Claude 的代理（L1 Haiku、L2 Sonnet），不交給 Codex，這樣實作者和驗證者才會分開。

## 派工前先檢查方案（每個 session 第一次派工前做一次）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ".claude/skills/codex/check-plan.ps1"
```

Linux／macOS／雲端 session：

```bash
bash .claude/skills/codex/check-plan.sh
```

- 輸出 `plus`、`pro`、`team`、`business`、`enterprise` 或 `edu`：可以派工。
- 輸出 `free` 或以 `none` 開頭：**不使用 Codex**。使用者說過「沒有付費方案就不需要」。改成以下做法，並在第一次回報時告訴使用者一次：
  - 寫程式：改派 Sonnet 協調者。
  - 圖像：改用 SVG、HTML／CSS 或程式繪圖。需要寫實照片或插畫時，請使用者自行提供素材。
- 這個 token 只代表登入當下的方案。取消訂閱後，可能要等重新登入才會變成 `free`。所以就算檢查結果是付費方案，派工時只要出現額度、方案或權限錯誤，也要照 `free` 處理。

## 固定設定

- Profile：`-p claude`，對應 `~/.codex/claude.config.toml`（範本在 repo 的 `tools/codex/claude.config.toml`，新電腦要先複製過去）（模型 `gpt-6.2-sol`、reasoning high）。不要改 `~/.codex/config.toml`，那是使用者自己的預設值。
  - 若 Codex 回報模型不支援，查 `~/.codex/models_cache.json` 裡 `visibility: "list"` 的模型，更新 profile 後告訴使用者。
  - 很難的任務可以加 `-m gpt-6.2-astra`。
- 規則前言：`.claude/skills/codex/preamble.md`（從 repo 根目錄算起）。每次派工都把它接在簡報前面，經由 stdin 傳入。
- 沙箱：`-s workspace-write -C <worktree 絕對路徑>`。不要用 `--dangerously-bypass-approvals-and-sandbox`，也不要用 `danger-full-access`。
- 每次都用 `-o <回報檔>` 存下最後的回報。

## 派工步驟

1. 先建好 git worktree。Codex 只在 worktree 裡工作。
2. 把簡報寫成檔案，放在 scratchpad（不放 repo）。簡報要寫：目標、要改的檔案範圍、完成標準、驗證指令；生成圖像時，再寫出輸出路徑、尺寸和風格。
3. 執行（Bash 工具；任務長就用 `run_in_background: true`，timeout 拉長）：

   ```bash
   cat "<repo 根目錄>/.claude/skills/codex/preamble.md" "<簡報檔>" \
     | codex exec -p claude -s workspace-write -C "<worktree>" \
         -o "<scratchpad>/codex-report-<輪次>.md" - \
       > "<scratchpad>/codex-run-<輪次>.log" 2>&1
   ```

   不在 git repo 裡時（例如只產圖），加上 `--skip-git-repo-check`。
4. 讀回報檔。log 開頭的 `session id:` 要記下來。
5. 交給 L1（Haiku）驗證。**Codex 自己說通過不算數。**
6. L1 沒過，就把失敗報告接續給同一個 session 修：

   ```bash
   cd "<worktree>" && cat "<失敗報告檔>" | codex exec resume -c sandbox_mode="workspace-write" <session id> -o "<回報檔>" - > "<log>" 2>&1
   ```

   **resume 不會沿用原本的 `-s workspace-write`**，沒加 `-c sandbox_mode="workspace-write"` 會變唯讀，Codex 只能分析、不能改檔（2026-12-10 踩過）。resume 也沒有 `-C` 和 `-p`，要先 `cd` 到 worktree（模型沿用原 session）。

7. 期末一樣做 L2（Sonnet），再開 PR 並合併。推送、PR 和合併都由主 session 決定，Codex 不做。

## 顧問審查

使用者在 2026-12-14 指定顧問由 Codex 的 astra 模型擔任。

- 每次都開新的 session，不要 resume 實作用的 session，也不要沿用上一次的顧問 session（除非是同一份審查來回修改）。
- 一律用唯讀沙箱，顧問不改任何檔案：

  ```bash
  cat "<審查請求檔>" \
    | codex exec -m gpt-6.3-astra -c model_reasoning_effort=high -s read-only -C "<worktree>" \
        -o "<scratchpad>/advisor-<主題>.md" - \
      > "<scratchpad>/advisor-<主題>.log" 2>&1
  ```

- 審查請求寫明：背景、要審的檔案路徑、要判斷的問題，以及回報格式（總評、必改、建議、可以不管的小事）。**不要接上 `preamble.md`**，那是給實作者的規則。
- 要看圖片時，在請求裡寫出圖片路徑，或用 `-i <圖片>` 附上。
- 實作者和顧問都是 GPT 模型，獨立性比較弱。所以重大的美感判斷（里程碑展示），主 session 要自己看過截圖並寫下意見，不能只轉述顧問的結論。
- astra 用不了時（額度、方案或模型錯誤），改由另開的 Opus 代理擔任顧問，並告訴使用者。

## 圖像生成

- 在簡報裡寫清楚：用途、尺寸或比例、風格、背景（要不要透明）、輸出檔名與路徑（在 worktree 內）。
- 產出後，主 session 用 Read 打開圖片親自看過，再決定要不要重生。
- 原始檔也會留在 `~/.codex/generated_images`，不必清理。

## 注意

- Plus 方案有用量上限。如果出現額度或速率限制錯誤，就停止派工，回報使用者，改由 Sonnet 協調者接手。
- 回報裡 Codex 給的檔案連結是絕對路徑，轉述給使用者時要改成相對路徑。
