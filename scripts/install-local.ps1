$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "[1/2] Kiem dinh plugin bang agy CLI..."
agy plugin validate --strict $RepoRoot
if ($LASTEXITCODE -ne 0) {
  throw "agy plugin validate failed with exit code $LASTEXITCODE"
}

Write-Host "[2/2] Cai dat plugin vao Antigravity..."
agy plugin install $RepoRoot
if ($LASTEXITCODE -ne 0) {
  throw "agy plugin install failed with exit code $LASTEXITCODE"
}

Write-Host "Hoan tat! Mo Antigravity va truy cap Customizations hoac link sidecar://anti-custom-studio/studio_hub/"
