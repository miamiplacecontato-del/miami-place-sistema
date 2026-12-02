# Guarda o token da Meta (Ads) no sistema sem aparecer na tela nem na conversa.
# Uso: powershell -NoProfile -File scripts\salvar-token-meta.ps1
$app = Split-Path -Parent $PSScriptRoot
$sec = Read-Host "Cole o token da Meta (nao aparece na tela) e aperte Enter" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$tok = [Runtime.InteropServices.Marshal]::PtrToStringAuto($ptr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
if (-not $tok -or $tok.Length -lt 40) { Write-Host "Token vazio ou curto demais. Nada foi salvo."; exit 1 }
$tok = $tok.Trim()

# 1) arquivo local de segredos (para eu poder testar aqui)
$f = Join-Path $app ".env.segredos"
$linhas = @(); if (Test-Path $f) { $linhas = Get-Content $f | Where-Object { $_ -notmatch '^META_ACCESS_TOKEN=' } }
$linhas += "META_ACCESS_TOKEN=$tok"
Set-Content -Path $f -Value $linhas -Encoding utf8
Write-Host "Salvo no .env.segredos"

# 2) Vercel (conta da loja, time miami-phone)
Push-Location $app
$tok | npx vercel env rm META_ACCESS_TOKEN production --scope miami-phone --yes 2>$null | Out-Null
$tok | npx vercel env add META_ACCESS_TOKEN production --scope miami-phone
Pop-Location
Write-Host "Pronto. Pode voltar para o Claude e avisar: token salvo."
