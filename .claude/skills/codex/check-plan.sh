#!/usr/bin/env bash
# 輸出 Codex 登入帳號的 ChatGPT 方案類型（只輸出方案名稱，不輸出任何 token）。
# 結果：plus / pro / team / business / enterprise / edu 可派工；free、none 或錯誤則不派工。
# Linux／macOS／雲端 session 用；Windows 用 check-plan.ps1。
command -v codex >/dev/null 2>&1 || { echo 'none: codex not installed'; exit 0; }
command -v node >/dev/null 2>&1 || { echo 'none: node not installed'; exit 0; }
AUTH="${CODEX_HOME:-$HOME/.codex}/auth.json"
[ -f "$AUTH" ] || { echo 'none: not logged in'; exit 0; }
node -e '
try {
  const a = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  const t = a.tokens && a.tokens.id_token;
  if (!t) { console.log("none: not logged in with ChatGPT"); process.exit(0); }
  const j = JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString("utf8"));
  const plan = (j["https://api.openai.com/auth"] || {}).chatgpt_plan_type;
  console.log(plan || "none: plan unknown");
} catch (e) { console.log("none: " + e.message); }
' "$AUTH"
