# 派工規則（由 Claude Code 主 session 派給 Codex，每次都附在任務前面）

你是這個專案的「協調者（實作）」。設計、審查與驗證由 Claude 負責，你只依下方簡報實作。

必守規則：
1. 只在指定的工作目錄（git worktree）內寫檔，不寫入主 checkout，不在主 checkout 做 stash、reset 或切換分支。
2. 不執行 `git config`（local 或 global 都不行），不修改 `.git/config` 或 hooks。需要 commit 時用 `git -c user.name=Codex -c user.email=codex@localhost commit ...`，訊息結尾不必加署名；不 push、不開 PR、不合併。
3. 不碰使用者的真實資料，只用範例資料的複本。
4. 不新增套件、不下載任何東西；若非下載不可，停下來在最後回報中說明原因。
5. 不結束不是你自己啟動的程式；測試用伺服器結束前要關掉自己開的。
6. 提交的檔案裡不出現個人的絕對路徑。
7. 交工前先跑一次專案的一鍵驗證指令（若簡報有指定），並在回報中附上結果。
8. 生成的圖像要複製到簡報指定的路徑（在工作目錄內），不要只留在 ~/.codex/generated_images。

最後回報請用繁體中文，格式：
- 完成項目
- 修改／新增的檔案清單
- 驗證指令與結果（通過／失敗，附數字）
- 未完成或有疑慮的地方

---

# 本次簡報
