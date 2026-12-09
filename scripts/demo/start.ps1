# SANAD local demo launcher + watchdog (Windows / PowerShell).
#
# Starts Docker PostgreSQL/Redis, the compiled NestJS API, and a tunnel.
# The tunnel can be:
#   - ngrok       (recommended: stable free dev domain)
#   - cloudflared (quick tunnel; URL changes on every restart)
#   - none        (local API only)
#
# Examples:
#   pnpm demo:start
#   pnpm demo:start -- -Tunnel ngrok -NgrokDomain sanad-demo.ngrok.app -Watch
#   pnpm demo:start -- -Tunnel cloudflared -Watch -SyncFallback
#   pnpm demo:start -- -Rebuild
#   pnpm demo:start -- -NoTunnel
#
# Secrets are never printed and never written to this repo. The ngrok
# authtoken must be installed once with:
#   ngrok config add-authtoken <token>
# Do not paste the token into chat, source, or logs.

[CmdletBinding()]
param(
  [ValidateSet("ngrok", "cloudflared", "none")]
  [string]$Tunnel = "cloudflared",
  [string]$NgrokDomain = $env:NGROK_DOMAIN,
  [int]$ApiPort = 3002,
  [string]$PublicHost = "sanad-edtech.vercel.app",
  [string]$WebOrigin = "https://sanad-edtech.vercel.app",
  [switch]$Rebuild,
  [switch]$Watch,
  [switch]$SyncFallback,
  [switch]$NoTunnel,
  [int]$WatchIntervalSeconds = 30
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ($NoTunnel) { $Tunnel = "none" }

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $repoRoot

$stateDir = Join-Path $env:TEMP "sanad-local"
$apiPidFile = Join-Path $stateDir "api.pid"
$tunnelPidFile = Join-Path $stateDir "tunnel.pid"
$tunnelUrlFile = Join-Path $stateDir "tunnel.url"
$stateFile = Join-Path $stateDir "demo-state.json"
$apiOut = Join-Path $stateDir "api.out.log"
$apiErr = Join-Path $stateDir "api.err.log"
$tunnelOut = Join-Path $stateDir "tunnel.out.log"
$tunnelErr = Join-Path $stateDir "tunnel.err.log"
$syncLog = Join-Path $stateDir "vercel-sync.log"

New-Item -ItemType Directory -Force -Path $stateDir | Out-Null

$migrationDbUrl = "postgresql://postgres:postgres@127.0.0.1:5432/learning_platform?schema=public"
# Runtime role from docker/postgres/init/01-create-app-user.sql. This is a
# local-only dev password; rotate it out of band for any shared deployment.
$runtimeDbUrl = "postgresql://app_user:app_user_password@127.0.0.1:5432/learning_platform?schema=public"

# Optional runtime override (for example after the Supabase cutover). The file
# lives outside the repo, holds a secret URL, and is never printed or committed.
$runtimeOverrideFile = Join-Path $stateDir "runtime-database-url.txt"
if (Test-Path $runtimeOverrideFile) {
  $runtimeOverride = (Get-Content $runtimeOverrideFile -Raw).Trim()
  if ($runtimeOverride) { $runtimeDbUrl = $runtimeOverride }
}
$runtimeIsLocal = $runtimeDbUrl -match "127\.0\.0\.1|localhost"
$allowedOrigins = "$WebOrigin,http://localhost:3001,http://127.0.0.1:3001"

$script:ApiPid = 0
$script:TunnelPid = 0
$script:PublicUrl = $null
$script:SyncPending = $false

function Write-Step([string]$Message) {
  Write-Host "[demo] $Message" -ForegroundColor Cyan
}

function Write-DemoWarning([string]$Message) {
  Write-Warning "[demo] $Message"
}

function Write-SyncLog([string]$Message) {
  $line = "$(Get-Date -Format o) $Message"
  Add-Content -Path $syncLog -Value $line -Encoding UTF8
  Write-Step "Vercel sync: $Message"
}

function Invoke-GitCapture([string[]]$Arguments) {
  # Capture git output and its exit code without letting progress written to
  # stderr terminate the launcher under $ErrorActionPreference = "Stop".
  # Piping a native command into Select-Object/Out-Null resets $LASTEXITCODE
  # to -1 in Windows PowerShell, so never check the code after a pipeline.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $output = & git @Arguments 2>&1
    $code = $LASTEXITCODE
    return [pscustomobject]@{
      ExitCode = $code
      Output = @($output)
    }
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Test-DockerEngine {
  # Native stderr (Docker Desktop not running) can become a terminating error
  # under $ErrorActionPreference = "Stop" in Windows PowerShell. Keep the probe
  # non-terminating so Ensure-Docker can actually start Docker Desktop.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    docker info *> $null
    return ($LASTEXITCODE -eq 0)
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Ensure-Docker {
  if (Test-DockerEngine) { return }

  $candidates = @(
    (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"),
    "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  )
  $dockerExe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $dockerExe) {
    throw "Docker Desktop was not found. Start Docker manually and retry."
  }

  Write-Step "Starting Docker Desktop..."
  Start-Process -FilePath $dockerExe -WindowStyle Minimized | Out-Null
  for ($i = 1; $i -le 60; $i++) {
    Start-Sleep -Seconds 5
    if (Test-DockerEngine) { return }
  }
  throw "Docker engine did not become ready in 5 minutes."
}

function Ensure-Containers {
  Ensure-Docker
  Write-Step "Starting PostgreSQL and Redis..."
  docker compose up -d postgres redis
  if ($LASTEXITCODE -ne 0) { throw "docker compose up failed." }

  $pgReady = $false
  for ($i = 1; $i -le 45; $i++) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      docker exec learning-platform-db pg_isready -U postgres *> $null
      $ready = ($LASTEXITCODE -eq 0)
    } finally {
      $ErrorActionPreference = $previous
    }
    if ($ready) {
      $pgReady = $true
      break
    }
    Start-Sleep -Seconds 2
  }
  if (-not $pgReady) { throw "PostgreSQL did not become ready." }

  $redisReady = $false
  for ($i = 1; $i -le 30; $i++) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      $pong = docker exec learning-platform-redis redis-cli ping 2>$null
    } finally {
      $ErrorActionPreference = $previous
    }
    if ($pong -match "PONG") {
      $redisReady = $true
      break
    }
    Start-Sleep -Seconds 2
  }
  if (-not $redisReady) { throw "Redis did not become ready." }
}

function Ensure-ApiBuild {
  $apiEntry = Join-Path $repoRoot "apps\api\dist\src\main.js"
  if (-not $Rebuild -and (Test-Path $apiEntry)) { return }

  Write-Step "Generating Prisma client..."
  pnpm --filter api exec prisma generate
  if ($LASTEXITCODE -ne 0) { throw "prisma generate failed." }

  Write-Step "Building the API..."
  pnpm --filter api run build
  if ($LASTEXITCODE -ne 0) { throw "API build failed." }
}

function Ensure-LocalEnv {
  $rootEnv = Join-Path $repoRoot ".env.local"
  if (Test-Path $rootEnv) { return }

  Write-Step "Creating local-only .env.local (gitignored)..."
  $jwt = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
  $videoToken = [guid]::NewGuid().ToString("N")
  $videoHmac = [guid]::NewGuid().ToString("N")
  $content = @"
DATABASE_URL="$runtimeDbUrl"
MIGRATION_DATABASE_URL="$migrationDbUrl"
JWT_SECRET="$jwt"
VIDEO_TOKEN_SECRET="$videoToken"
VIDEO_WATERMARK_HMAC_SECRET="$videoHmac"
ALLOWED_ORIGINS="$allowedOrigins"
NODE_ENV="production"
PORT="$ApiPort"
LOG_LEVEL="info"
"@
  Set-Content -Path $rootEnv -Value $content -Encoding UTF8
}

function Stop-PidFile([string]$Path) {
  if (-not (Test-Path $Path)) { return }
  $pidText = Get-Content $Path -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pidText -and $pidText -match "^\d+$") {
    Stop-Process -Id ([int]$pidText) -Force -ErrorAction SilentlyContinue
  }
  Remove-Item $Path -Force -ErrorAction SilentlyContinue
}

function Test-ProcessRunning([int]$ProcessId) {
  if ($ProcessId -le 0) { return $false }
  return [bool](Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)
}

function Test-ApiHealth {
  # Do not use curl.exe here: under $ErrorActionPreference = "Stop", a
  # connection-refused native stderr line becomes a terminating error and the
  # startup loop aborts before the API has a chance to bind. Invoke-WebRequest
  # with an explicit try/catch keeps the wait loop alive.
  try {
    # 15s, not 5s: a hosted database (Supabase) is several round trips away and
    # a short probe would kill a healthy API during a latency spike.
    $response = Invoke-WebRequest -Uri "http://localhost:$ApiPort/api/health" -UseBasicParsing -TimeoutSec 15 -ErrorAction Stop
    return ($response.StatusCode -eq 200 -and $response.Content -match '"status"\s*:\s*"ok"')
  } catch {
    return $false
  }
}

function Wait-ApiHealthy([int]$Attempts = 30) {
  for ($i = 1; $i -le $Attempts; $i++) {
    Start-Sleep -Seconds 2
    if (Test-ApiHealth) { return $true }
  }
  return $false
}

function Get-PortOwnerPid([int]$Port) {
  try {
    $connection = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
      Select-Object -First 1
    if ($connection) { return [int]$connection.OwningProcess }
  } catch {
    # Get-NetTCPConnection is unavailable on some minimal Windows images.
  }
  return 0
}

function Test-AppUserConnection {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    docker exec -e PGPASSWORD=app_user_password learning-platform-db psql `
      -U app_user -d learning_platform -Atc "SELECT 1" *> $null
    return ($LASTEXITCODE -eq 0)
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Start-Api {
  $portOwner = Get-PortOwnerPid $ApiPort
  if ($portOwner -gt 0 -and -not $Rebuild -and (Test-ApiHealth)) {
    $portOwner | Set-Content $apiPidFile
    $script:ApiPid = $portOwner
    Write-Step "API already healthy on port $ApiPort (PID $portOwner); reusing it."
    return
  }

  if ($portOwner -gt 0) {
    Write-DemoWarning "Stopping process $portOwner on port $ApiPort before restart."
    Stop-Process -Id $portOwner -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
  }

  Stop-PidFile $apiPidFile
  Remove-Item $apiOut, $apiErr -Force -ErrorAction SilentlyContinue

  if ($runtimeIsLocal -and -not (Test-AppUserConnection)) {
    throw "app_user cannot connect to the local learning_platform database. Restore the role/password from docker/postgres/init/01-create-app-user.sql before starting the API."
  }

  # Runtime uses app_user (FORCE RLS); MIGRATION_DATABASE_URL stays available
  # to operator commands but is no longer selected by PrismaService.
  $env:DATABASE_URL = $runtimeDbUrl
  $env:MIGRATION_DATABASE_URL = $migrationDbUrl
  $env:ALLOWED_ORIGINS = $allowedOrigins
  $env:NODE_ENV = "production"
  $env:PORT = "$ApiPort"
  $env:LOG_LEVEL = "info"

  $api = Start-Process -FilePath "node" `
    -ArgumentList "apps/api/dist/src/main.js" `
    -WorkingDirectory $repoRoot `
    -RedirectStandardOutput $apiOut `
    -RedirectStandardError $apiErr `
    -WindowStyle Hidden `
    -PassThru
  $api.Id | Set-Content $apiPidFile
  $script:ApiPid = $api.Id
  Write-Step "API PID $($api.Id) started."

  if (-not (Wait-ApiHealthy 30)) {
    Write-Host "API health failed. Recent logs:" -ForegroundColor Red
    Get-Content $apiOut -Tail 40 -ErrorAction SilentlyContinue
    Get-Content $apiErr -Tail 40 -ErrorAction SilentlyContinue
    throw "API did not become healthy."
  }
  Write-Step "API health: OK"
}

function Test-TenantDomain {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $check = docker exec learning-platform-db psql -U postgres -d learning_platform -Atc "SELECT 1 FROM tenant_domains WHERE domain = '$PublicHost';" 2>$null
    $exitCode = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($exitCode -ne 0) {
    Write-DemoWarning "Could not verify tenant_domains in PostgreSQL."
    return
  }
  if ($check -ne "1") {
    Write-DemoWarning "The local database is missing the '$PublicHost' tenant domain."
    Write-DemoWarning "Run the seed with PROD_TENANT_DOMAINS='$PublicHost' before using the tunnel."
  }
}

function Get-Cloudflared {
  $cf = Join-Path $stateDir "cloudflared.exe"
  if (Test-Path $cf) { return $cf }

  Write-Step "Downloading cloudflared..."
  Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cf -UseBasicParsing
  return $cf
}

function Get-Ngrok {
  $command = Get-Command ngrok -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }

  $ngrok = Join-Path $stateDir "ngrok.exe"
  if (Test-Path $ngrok) { return $ngrok }

  Write-Step "Downloading ngrok..."
  $zip = Join-Path $stateDir "ngrok.zip"
  Invoke-WebRequest -Uri "https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-windows-amd64.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $stateDir -Force
  if (-not (Test-Path $ngrok)) { throw "ngrok download did not produce ngrok.exe." }
  return $ngrok
}

function Test-TunnelHealth {
  if (-not (Test-Path $tunnelPidFile) -or -not (Test-Path $tunnelUrlFile)) {
    return $false
  }
  $pidText = Get-Content $tunnelPidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not ($pidText -match "^\d+$")) { return $false }
  $tunnelPid = [int]$pidText
  if (-not (Test-ProcessRunning $tunnelPid)) { return $false }

  $process = Get-Process -Id $tunnelPid -ErrorAction SilentlyContinue
  if (-not $process -or $process.ProcessName -notmatch "cloudflared") {
    return $false
  }

  $url = (Get-Content $tunnelUrlFile -Raw -ErrorAction SilentlyContinue).Trim()
  if (-not $url) { return $false }
  try {
    $response = Invoke-WebRequest -Uri "$url/api/health" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    return ($response.StatusCode -eq 200)
  } catch {
    return $false
  }
}

function Start-Cloudflared {
  # Reuse a healthy quick tunnel instead of generating a new URL and forcing a
  # Vercel redeploy on every launcher/watchdog start. If it is unhealthy, the
  # normal stop-and-replace path below still runs.
  if (Test-TunnelHealth) {
    $script:PublicUrl = (Get-Content $tunnelUrlFile -Raw).Trim()
    $pidText = Get-Content $tunnelPidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pidText -match "^\d+$") { $script:TunnelPid = [int]$pidText }
    Write-Step "Cloudflare quick tunnel already healthy: $($script:PublicUrl); reusing it."
    return
  }

  Stop-PidFile $tunnelPidFile
  Remove-Item $tunnelOut, $tunnelErr -Force -ErrorAction SilentlyContinue
  $cf = Get-Cloudflared

  $argList = @(
    "tunnel",
    # 127.0.0.1, not localhost: Node may bind IPv4 only, while localhost can
    # resolve to ::1 first and cloudflared then reports "connection refused".
    "--url", "http://127.0.0.1:$ApiPort",
    "--http-host-header", $PublicHost,
    "--no-autoupdate"
  )
  $tunnel = Start-Process -FilePath $cf -ArgumentList $argList `
    -WorkingDirectory $repoRoot `
    -RedirectStandardOutput $tunnelOut `
    -RedirectStandardError $tunnelErr `
    -WindowStyle Hidden `
    -PassThru
  $tunnel.Id | Set-Content $tunnelPidFile
  $script:TunnelPid = $tunnel.Id

  $url = $null
  for ($i = 1; $i -le 30; $i++) {
    Start-Sleep -Seconds 2
    $text = (Get-Content $tunnelOut -Raw -ErrorAction SilentlyContinue) + (Get-Content $tunnelErr -Raw -ErrorAction SilentlyContinue)
    $match = [regex]::Match($text, "https://[a-zA-Z0-9-]+\.trycloudflare\.com")
    if ($match.Success) { $url = $match.Value; break }
  }
  if (-not $url) {
    Get-Content $tunnelErr -Tail 40 -ErrorAction SilentlyContinue
    throw "Cloudflare Tunnel URL was not found."
  }

  $url | Set-Content $tunnelUrlFile
  $script:PublicUrl = $url
  Write-Step "Cloudflare quick tunnel: $url"
}

function Start-Ngrok {
  # Mirror Start-Cloudflared: reuse a healthy ngrok tunnel, including the free
  # static domain, so the 30s supervisor does not rotate the URL every cycle.
  if (Test-TunnelHealth) {
    $script:PublicUrl = (Get-Content $tunnelUrlFile -Raw).Trim()
    $pidText = Get-Content $tunnelPidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pidText -match "^\d+$") { $script:TunnelPid = [int]$pidText }
    Write-Step "ngrok tunnel already healthy: $($script:PublicUrl); reusing it."
    return
  }

  Stop-PidFile $tunnelPidFile
  Remove-Item $tunnelOut, $tunnelErr -Force -ErrorAction SilentlyContinue
  $ngrok = Get-Ngrok

  $configCheck = & $ngrok config check 2>&1
  if ($LASTEXITCODE -ne 0) {
    throw "ngrok is not authenticated. Run 'ngrok config add-authtoken <token>' once, then retry. Never commit or paste the token."
  }

  if (-not $NgrokDomain) {
    Write-DemoWarning "No -NgrokDomain / NGROK_DOMAIN set. The ngrok URL will change on every restart."
    Write-DemoWarning "Claim a free static domain in the ngrok dashboard and set NGROK_DOMAIN for a stable URL."
  }

  $argList = @("http", "$ApiPort", "--host-header=$PublicHost")
  if ($NgrokDomain) { $argList += "--domain=$NgrokDomain" }

  $tunnel = Start-Process -FilePath $ngrok -ArgumentList $argList `
    -WorkingDirectory $repoRoot `
    -RedirectStandardOutput $tunnelOut `
    -RedirectStandardError $tunnelErr `
    -WindowStyle Hidden `
    -PassThru
  $tunnel.Id | Set-Content $tunnelPidFile
  $script:TunnelPid = $tunnel.Id

  if ($NgrokDomain) {
    $script:PublicUrl = "https://$NgrokDomain"
  } else {
    $script:PublicUrl = $null
    for ($i = 1; $i -le 30; $i++) {
      Start-Sleep -Seconds 2
      try {
        $tunnels = Invoke-RestMethod -Uri "http://127.0.0.1:4040/api/tunnels" -TimeoutSec 3
        $https = $tunnels.tunnels | Where-Object { $_.public_url -like "https://*" } | Select-Object -First 1
        if ($https) { $script:PublicUrl = $https.public_url; break }
      } catch {
        # ngrok local API may not be ready yet.
      }
    }
    if (-not $script:PublicUrl) {
      Get-Content $tunnelErr -Tail 40 -ErrorAction SilentlyContinue
      throw "ngrok URL was not found."
    }
  }

  $script:PublicUrl | Set-Content $tunnelUrlFile
  Write-Step "ngrok tunnel: $($script:PublicUrl)"
}

function Start-Tunnel {
  if ($Tunnel -eq "none") { return }
  if ($Tunnel -eq "ngrok") { Start-Ngrok; return }
  Start-Cloudflared
}

function Write-DemoState {
  $state = [ordered]@{
    provider = $Tunnel
    publicUrl = $script:PublicUrl
    apiPort = $ApiPort
    publicHost = $PublicHost
    startedAt = (Get-Date).ToString("o")
  }
  $state | ConvertTo-Json | Set-Content $stateFile -Encoding UTF8
}

function Show-DemoSummary {
  Write-Host ""
  Write-Host "Local API:   http://localhost:$ApiPort/api/health" -ForegroundColor Green
  if ($script:PublicUrl) {
    Write-Host "Public API:  $script:PublicUrl" -ForegroundColor Green
    Write-Host ""
    Write-Host "Vercel -> Settings -> Environment Variables -> API_PROXY_TARGET (Production):"
    Write-Host "  $script:PublicUrl"
    Write-Host "Redeploy once. Do not use NEXT_PUBLIC_API_URL."
    if ($Tunnel -eq "cloudflared") {
      Write-Host ""
      Write-Host "This is a quick tunnel: the URL changes on every restart." -ForegroundColor Yellow
      if ($SyncFallback) {
        Write-Host "Fallback sync is enabled: the launcher will commit/push the new URL and Vercel will redeploy." -ForegroundColor Yellow
        Write-Host "Log: $syncLog" -ForegroundColor Yellow
      } else {
        Write-Host "Use -Tunnel ngrok with a free static domain for a stable demo." -ForegroundColor Yellow
      }
    }
  } else {
    Write-Host "Tunnel disabled. Local API only." -ForegroundColor Yellow
  }
  Write-Host ""
  Write-Host "State and logs: $stateDir"
}

function Sync-VercelFallback {
  if (-not $SyncFallback) {
    $script:SyncPending = $false
    return
  }
  if ($Tunnel -ne "cloudflared") {
    $script:SyncPending = $false
    Write-SyncLog "Skipped: only quick-tunnel URLs need fallback sync."
    return
  }
  if (-not $script:PublicUrl) {
    $script:SyncPending = $true
    Write-SyncLog "Skipped: no public URL yet; will retry."
    return
  }

  $configPath = Join-Path $repoRoot "apps\web\next.config.mjs"
  if (-not (Test-Path $configPath)) {
    $script:SyncPending = $false
    Write-SyncLog "Skipped: apps/web/next.config.mjs was not found."
    return
  }

  $content = [System.IO.File]::ReadAllText($configPath, [System.Text.Encoding]::UTF8)
  $pattern = '(?s)(const FALLBACK_DEMO_TUNNEL_ORIGIN\s*=\s*\r?\n\s*")[^"]+(")'
  $match = [regex]::Match($content, $pattern)
  if (-not $match.Success) {
    $script:SyncPending = $false
    Write-SyncLog "Skipped: fallback marker was not found."
    return
  }
  $needsWrite = (($match.Groups[1].Value + $script:PublicUrl + $match.Groups[2].Value) -ne $match.Value)
  if (-not $needsWrite -and -not $script:SyncPending) {
    Write-SyncLog "Fallback already points at $($script:PublicUrl); no pending sync."
    return
  }

  # Only automate on a clean, synchronised main branch. This prevents the
  # launcher from committing or pushing unrelated local work.
  $branchResult = Invoke-GitCapture @("rev-parse", "--abbrev-ref", "HEAD")
  $branch = if ($branchResult.Output.Count -gt 0) { ([string]$branchResult.Output[0]).Trim() } else { "" }
  if ($branchResult.ExitCode -ne 0 -or $branch -ne "main") {
    $script:SyncPending = $false
    Write-SyncLog "Skipped: repository is not on main (git exit $($branchResult.ExitCode), branch '$branch')."
    return
  }

  $statusResult = Invoke-GitCapture @("status", "--porcelain")
  if ($statusResult.ExitCode -ne 0) {
    $script:SyncPending = $true
    Write-SyncLog "Skipped: git status failed (exit $($statusResult.ExitCode)); will retry."
    return
  }
  # The fallback file itself may be dirty only when it already contains the
  # target URL (for example after add/commit failed). Any other tracked change
  # is unrelated local work and stops the automation.
  $allowedConfigChange = -not $needsWrite
  $unrelated = @($statusResult.Output | Where-Object {
      if ($_ -match '^\?\?') { return $false }
      if ($allowedConfigChange -and $_ -match 'apps[\\/]web[\\/]next\.config\.mjs$') { return $false }
      return $true
    })
  if ($unrelated.Count -gt 0) {
    $script:SyncPending = $true
    Write-SyncLog "Skipped: working tree has tracked changes; commit or stash them first; will retry."
    return
  }

  $fetchResult = Invoke-GitCapture @("fetch", "origin", "main", "--quiet")
  if ($fetchResult.ExitCode -ne 0) {
    $script:SyncPending = $true
    Write-SyncLog "Skipped: git fetch failed (exit $($fetchResult.ExitCode)); will retry."
    return
  }
  $headResult = Invoke-GitCapture @("rev-parse", "HEAD")
  $remoteResult = Invoke-GitCapture @("rev-parse", "origin/main")
  $head = if ($headResult.Output.Count -gt 0) { ([string]$headResult.Output[0]).Trim() } else { "" }
  $remote = if ($remoteResult.Output.Count -gt 0) { ([string]$remoteResult.Output[0]).Trim() } else { "" }
  if (-not $head -or -not $remote) {
    $script:SyncPending = $true
    Write-SyncLog "Skipped: could not read HEAD or origin/main; will retry."
    return
  }

  # A previous sync may have committed locally but failed to push. Allow only
  # those sync commits to be retried; never push unrelated local history.
  if ($head -ne $remote) {
    $behindResult = Invoke-GitCapture @("rev-list", "--count", "HEAD..origin/main")
    $behindText = if ($behindResult.Output.Count -gt 0) { ([string]$behindResult.Output[0]).Trim() } else { "" }
    $behind = -1
    if (-not [int]::TryParse($behindText, [ref]$behind)) { $behind = -1 }
    if ($behindResult.ExitCode -ne 0 -or $behind -ne 0) {
      $script:SyncPending = $false
      Write-SyncLog "Skipped: local main is behind or diverged from origin/main (behind=$behindText)."
      return
    }
    $logResult = Invoke-GitCapture @("log", "origin/main..HEAD", "--format=%s")
    if ($logResult.ExitCode -ne 0) {
      $script:SyncPending = $true
      Write-SyncLog "Skipped: could not inspect local commits; will retry."
      return
    }
    $unexpected = @($logResult.Output | Where-Object { $_ -and $_.Trim() -ne "chore: sync demo tunnel fallback" })
    if ($unexpected.Count -gt 0) {
      $script:SyncPending = $true
      Write-SyncLog "Skipped: local main has commits that are not tunnel-fallback syncs; will retry after they are pushed."
      return
    }
  }

  if ($needsWrite) {
    $prefix = $content.Substring(0, $match.Groups[1].Index + $match.Groups[1].Length)
    $suffix = $content.Substring($match.Groups[2].Index)
    $newContent = $prefix + $script:PublicUrl + $suffix
    [System.IO.File]::WriteAllText($configPath, $newContent, (New-Object System.Text.UTF8Encoding($false)))
    Write-SyncLog "Updated fallback to $($script:PublicUrl)."
  }

  # Commit the file if it still has an uncommitted change (first sync or a
  # previous add/commit failure).
  $configStatus = Invoke-GitCapture @("status", "--porcelain", "--", "apps/web/next.config.mjs")
  if ($configStatus.ExitCode -ne 0) {
    $script:SyncPending = $true
    Write-SyncLog "Skipped: could not inspect the fallback file; will retry."
    return
  }
  if ($configStatus.Output.Count -gt 0) {
    $addResult = Invoke-GitCapture @("add", "--", "apps/web/next.config.mjs")
    if ($addResult.ExitCode -ne 0) {
      $script:SyncPending = $true
      Write-SyncLog "git add failed (exit $($addResult.ExitCode)); will retry: $($addResult.Output -join ' ')"
      return
    }
    $message = "chore: sync demo tunnel fallback"
    $body = "Automated by scripts/demo/start.ps1 because the Cloudflare quick tunnel changed to $($script:PublicUrl)."
    $commitResult = Invoke-GitCapture @("commit", "-m", $message, "-m", $body)
    if ($commitResult.ExitCode -ne 0) {
      $script:SyncPending = $true
      Write-SyncLog "git commit failed (exit $($commitResult.ExitCode)); will retry: $($commitResult.Output -join ' ')"
      return
    }
  }

  $headAfterResult = Invoke-GitCapture @("rev-parse", "HEAD")
  $headAfter = if ($headAfterResult.Output.Count -gt 0) { ([string]$headAfterResult.Output[0]).Trim() } else { "" }
  if ($headAfter -and $headAfter -eq $remote) {
    $script:SyncPending = $false
    Write-SyncLog "Fallback is current and pushed ($($script:PublicUrl))."
    return
  }

  $pushResult = Invoke-GitCapture @("push", "origin", "main")
  if ($pushResult.ExitCode -ne 0) {
    $script:SyncPending = $true
    Write-SyncLog "Commit created but git push failed (exit $($pushResult.ExitCode)); will retry: $($pushResult.Output -join ' ')"
    return
  }
  $script:SyncPending = $false
  Write-SyncLog "Pushed the fallback update; Vercel will redeploy automatically."
}

function Watch-Demo {
  Write-Step "Watchdog enabled (every $WatchIntervalSeconds seconds). Press Ctrl+C to stop."
  while ($true) {
    Start-Sleep -Seconds $WatchIntervalSeconds
    try {
      if (-not (Test-ApiHealth)) {
        Write-DemoWarning "API health failed. Checking Docker and restarting the API..."
        Ensure-Containers
        Start-Api
      }

      if ($Tunnel -ne "none" -and -not (Test-ProcessRunning $script:TunnelPid)) {
        Write-DemoWarning "Tunnel process is not running. Restarting it..."
        $previousUrl = $script:PublicUrl
        Start-Tunnel
        if ($script:PublicUrl -ne $previousUrl) {
          Write-DemoWarning "Tunnel URL changed: $previousUrl -> $($script:PublicUrl)"
          if ($SyncFallback) {
            $script:SyncPending = $true
            Sync-VercelFallback
          } else {
            Write-DemoWarning "Update Vercel API_PROXY_TARGET and redeploy, or use a stable ngrok domain."
          }
        }
      }

      if ($SyncFallback -and $Tunnel -eq "cloudflared" -and $script:SyncPending) {
        Sync-VercelFallback
      }

      Write-DemoState
    } catch {
      Write-DemoWarning "Watchdog iteration failed: $($_.Exception.Message)"
    }
  }
}

try {
  Ensure-Docker
  Ensure-Containers
  Ensure-ApiBuild
  Ensure-LocalEnv

  Write-Step "Starting API..."
  Start-Api
  Test-TenantDomain

  Write-Step "Starting tunnel ($Tunnel)..."
  Start-Tunnel
  $script:SyncPending = $true
  Sync-VercelFallback
  Write-DemoState
  Show-DemoSummary

  if ($Watch) { Watch-Demo }
} catch {
  Write-Host ""
  Write-Host "Demo startup failed: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Logs: $stateDir"
  exit 1
}
