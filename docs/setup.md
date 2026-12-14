# 新電腦環境設定

在另一台電腦接手這個專案時，照下面的步驟做一次。

## 1. 需要的工具

| 工具 | 用途 | 確認指令 |
|---|---|---|
| Git | 版本控制 | `git --version` |
| Node.js 24 以上 | 執行與驗證 | `node --version` |
| GitHub CLI | 開 PR 和合併 | `gh auth status` |
| Claude Code（桌面 app 或 CLI） | 主 session 和各種代理 | — |
| Codex CLI，並用 ChatGPT 付費方案登入 | 實作和圖像生成 | `codex --version` |

## 2. 取得 repo

```powershell
git clone https://github.com/<帳號>/animi-paint.git C:\dev\animi_paint
```

- 如果這台電腦沒有設定 git 身分，就在**自己的終端機**手動設一次。代理不得執行 `git config`。

## 3. Codex 的 profile

把 repo 裡的範本複製到 Codex 的設定資料夾：

```powershell
Copy-Item tools\codex\claude.config.toml "$env:USERPROFILE\.codex\claude.config.toml"
```

確認方案（應該輸出 `plus` 或其他付費方案）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .claude\skills\codex\check-plan.ps1
```

Linux／macOS 用：

```bash
bash .claude/skills/codex/check-plan.sh
```

## 3b. 雲端 session（claude.ai/code）

- 使用個人環境 **`animi-paint`**。它的網路開放 `auth.openai.com`、`chatgpt.com`、`api.openai.com`，設定腳本會自動安裝 Codex CLI 並複製 profile。
- 登入憑證只存在容器內，**每個新 session 都要重新登入一次**：主 session 在背景執行 `codex login --device-auth`，把網址和一次性代碼交給使用者，使用者在瀏覽器輸入後完成登入。
- 已知限制：Codex 會連 `ab.chatgpt.com`（遙測，可忽略）和多個 `sdmntpr*.oaiusercontent.com`（可能是圖像或檔案下載）。目前都沒開放；第一次派圖像任務時，看實際用到哪幾個主機再補開。

## 4. 開始工作

用 Claude Code 打開 repo 資料夾，跟它說「讀交接文件，繼續」。

- 專案的 `CLAUDE.md` 和 `.claude/skills/codex/` 會自動載入，工作流程和這台電腦完全相同。
- 如果新電腦的全域 `~/.claude/CLAUDE.md` 也寫了同一套流程，兩者會並存；有衝突時以專案的版本為準。
