# 輸出 Codex 登入帳號的 ChatGPT 方案類型（只輸出方案名稱，不輸出任何 token）。
# 結果：plus / pro / team / business / enterprise / edu 可派工；free、none 或錯誤則不派工。
$ErrorActionPreference = 'Stop'
try {
    if (-not (Get-Command codex -ErrorAction SilentlyContinue)) { 'none: codex not installed'; exit 0 }
    $a = Get-Content (Join-Path $env:USERPROFILE '.codex\auth.json') -Raw | ConvertFrom-Json
    $t = $a.tokens.id_token
    if (-not $t) { 'none: not logged in with ChatGPT'; exit 0 }
    $p = $t.Split('.')[1].Replace('-', '+').Replace('_', '/')
    while ($p.Length % 4) { $p += '=' }
    $j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p)) | ConvertFrom-Json
    $plan = $j.'https://api.openai.com/auth'.chatgpt_plan_type
    if ($plan) { $plan } else { 'none: plan unknown' }
} catch { 'none: ' + $_.Exception.Message }
