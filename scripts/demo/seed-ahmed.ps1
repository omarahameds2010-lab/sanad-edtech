# Idempotent seed for Mr. Ahmed Gamal's secondary space.
# Run from the repo root after the base demo seed. Uses the owner URL,
# never the runtime app_user URL.

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $repoRoot

if (-not $env:MIGRATION_DATABASE_URL) {
  $env:MIGRATION_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/learning_platform?schema=public"
}
if (-not $env:DATABASE_URL) {
  $env:DATABASE_URL = $env:MIGRATION_DATABASE_URL
}

Write-Host "[demo] Seeding Mr. Ahmed Gamal's space..." -ForegroundColor Cyan
pnpm --filter api exec ts-node --transpile-only -r tsconfig-paths/register prisma/seed-ahmed.ts
if ($LASTEXITCODE -ne 0) {
  throw "Ahmed demo seed failed."
}

Write-Host "[demo] Mr. Ahmed Gamal's space is ready." -ForegroundColor Green
