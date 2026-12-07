# Re-add the real lecture content (video + assignment + exam per lecture)
# to the local demo database. Idempotent: safe to run any time, and the
# recovery step after `pnpm demo:reset` (the reset truncates these rows).
#
# Usage: pnpm demo:seed:lectures

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $repoRoot

$container = "learning-platform-db"
$running = docker inspect -f "{{.State.Running}}" $container 2>$null
if ($running -ne "true") {
  throw "Container $container is not running. Start the demo database first."
}

# Seeds run as the table owner/superuser so FORCE RLS cannot hide rows.
# The runtime API keeps using app_user separately.
$ownerUrl = "postgresql://postgres:postgres@127.0.0.1:5432/learning_platform?schema=public"
$env:DATABASE_URL = $ownerUrl
$env:MIGRATION_DATABASE_URL = $ownerUrl

Write-Host "[demo] Seeding the real lecture content..." -ForegroundColor Cyan
pnpm --filter api seed:lectures
if ($LASTEXITCODE -ne 0) {
  throw "Lecture seed failed."
}

Write-Host "[demo] Lecture content is ready." -ForegroundColor Green
