$ErrorActionPreference = 'Stop'

$candidates = @(
  "$env:LOCALAPPDATA\Programs\Antigravity\Antigravity.exe",
  "$env:ProgramFiles\Antigravity\Antigravity.exe"
)

$exe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) {
  Write-Error "Khong tim thay Antigravity.exe trong thu muc cai dat mac dinh."
  exit 1
}

$procs = Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue
if ($procs) {
  Write-Host "Dang dong Antigravity de khoi dong lai voi --remote-debugging-port=0..." -ForegroundColor Cyan
  foreach ($p in $procs) {
    try { $null = $p.CloseMainWindow() } catch {}
  }
  for ($i = 0; $i -lt 18; $i++) {
    Start-Sleep -Milliseconds 350
    if (-not (Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue)) { break }
  }
  $left = Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue
  if ($left) {
    $left | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 600
  }
}

Start-Process -FilePath $exe -ArgumentList @('--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1')
Write-Host "Da mo Antigravity voi CDP loopback cho AntiCustom Studio." -ForegroundColor Green
