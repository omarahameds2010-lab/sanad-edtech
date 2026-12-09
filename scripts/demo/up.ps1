<#
.SYNOPSIS
  One command that brings the demo back after a reboot.

.DESCRIPTION
  1. Ensures Docker Desktop, PostgreSQL, Redis, the local API (:3002) and the tunnel are up
     by calling scripts/demo/start.ps1 (idempotent: a healthy API/tunnel is reused).
  2. Points the Vercel fallback at the live tunnel URL using a throw-away worktree of
     origin/main, so it works even when the main checkout is on another branch or has
     uncommitted team work. The change is a one-line commit pushed to main; Vercel
     redeploys automatically.
  3. Waits for https://sanad-edtech.vercel.app/api/health to return ok.

.PARAMETER Tunnel
  cloudflared (default) or ngrok.

.PARAMETER NgrokDomain
  Optional free static ngrok domain. Set NGROK_DOMAIN instead of passing it every time.

.PARAMETER Watch
  Keep supervising: every IntervalSeconds it re-runs the idempotent start and re-syncs
  the fallback when the tunnel URL changes. This is what the Windows Startup entry uses.

.PARAMETER Once
  Explicit single pass (default behaviour when -Watch is not supplied).

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo/up.ps1

.EXAMPLE
  pnpm demo:up
#>
param(
  [ValidateSet("cloudflared", "ngrok")]
  [string]$Tunnel = "cloudflared",
  [string]$NgrokDomain = $env:NGROK_DOMAIN,
  [switch]$Watch,
  [switch]$Once,
  [int]$IntervalSeconds = 30
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ($Watch) { $Once = $false } else { $Once = $true }

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$startScript = Join-Path $PSScriptRoot "start.ps1"
$stateDir = Join-Path $env:TEMP "sanad-local"
$syncLog = Join-Path $stateDir "up-sync.log"
$lockFile = Join-Path $stateDir "up.lock"
$tunnelUrlFile = Join-Path $stateDir "tunnel.url"
$liveHealth = "https://sanad-edtech.vercel.app/api/health"

New-Item -ItemType Directory -Force -Path $stateDir | Out-Null

function Write-UpLog([string]$Message) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
  Add-Content -LiteralPath $syncLog -Value $line -Encoding UTF8
  Write-Host "[up] $Message"
}

function Test-AlivePid([string]$Text) {
  if (-not ($Text -match "^\d+$")) { return $false }
  return [bool](Get-Process -Id ([int]$Text) -ErrorAction SilentlyContinue)
}

# One watchdog at a time. A stale lock (machine rebooted) is replaced.
if ($Watch) {
  if (Test-Path $lockFile) {
    $existing = (Get-Content -LiteralPath $lockFile -Raw -ErrorAction SilentlyContinue).Trim()
    if (Test-AlivePid $existing) {
      Write-UpLog "Watchdog already running (PID $existing); nothing to do."
      exit 0
    }
  }
  $PID | Set-Content -LiteralPath $lockFile -Encoding ASCII
}

function Invoke-StartScript {
  $arguments = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $startScript, "-Tunnel", $Tunnel)
  # An empty string would be dropped by the native argument parser and leave
  # -NgrokDomain without a value, so only pass it when it is set.
  if ($NgrokDomain) { $arguments += @("-NgrokDomain", $NgrokDomain) }
  & powershell.exe @arguments
  return ($LASTEXITCODE -eq 0)
}

function Sync-VercelFallback([string]$PublicUrl) {
  $pattern = '(?s)(const FALLBACK_DEMO_TUNNEL_ORIGIN\s*=\s*\r?\n\s*")[^"]+(")'
  $worktree = Join-Path $stateDir "sync-worktree"

  for ($attempt = 1; $attempt -le 3; $attempt++) {
    try {
      if (Test-Path $worktree) {
        git -C $repoRoot worktree remove --force $worktree 2>$null | Out-Null
      }
      # A crashed previous run can leave a registered-but-missing worktree.
      git -C $repoRoot worktree prune 2>$null | Out-Null

      git -C $repoRoot fetch origin main --quiet
      if ($LASTEXITCODE -ne 0) { throw "git fetch origin main failed." }

      git -C $repoRoot worktree add --force --detach --quiet $worktree origin/main
      if ($LASTEXITCODE -ne 0) { throw "git worktree add failed." }

      $configPath = Join-Path $worktree "apps\web\next.config.mjs"
      $content = [System.IO.File]::ReadAllText($configPath, [System.Text.Encoding]::UTF8)
      $match = [regex]::Match($content, $pattern)
      if (-not $match.Success) { throw "FALLBACK_DEMO_TUNNEL_ORIGIN marker was not found." }

      $current = $match.Groups[1].Value + $match.Groups[2].Value
      if ($match.Groups[1].Value + $PublicUrl + $match.Groups[2].Value -eq $match.Value) {
        Write-UpLog "Vercel fallback already points at $PublicUrl."
        git -C $repoRoot worktree remove --force $worktree 2>$null | Out-Null
        return $true
      }

      $newContent = $match.Groups[1].Value + $PublicUrl + $match.Groups[2].Value
      [System.IO.File]::WriteAllText(
        $configPath,
        $content.Substring(0, $match.Index) + $newContent + $content.Substring($match.Index + $match.Length),
        (New-Object System.Text.UTF8Encoding($false))
      )

      git -C $worktree add -- apps/web/next.config.mjs
      if ($LASTEXITCODE -ne 0) { throw "git add failed." }

      git -C $worktree commit --no-verify --quiet `
        -m "chore: sync demo tunnel fallback" `
        -m "Automated by scripts/demo/up.ps1 because the tunnel changed to $PublicUrl." | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "git commit failed." }

      git -C $worktree push origin HEAD:main 2>&1 | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "git push was rejected (origin/main moved)." }

      Write-UpLog "Pushed fallback $PublicUrl; Vercel is redeploying."
      git -C $repoRoot worktree remove --force $worktree 2>$null | Out-Null
      return $true
    } catch {
      Write-UpLog "Sync attempt $attempt failed: $($_.Exception.Message)"
      if (Test-Path $worktree) {
        git -C $repoRoot worktree remove --force $worktree 2>$null | Out-Null
      }
      Start-Sleep -Seconds 5
    }
  }

  return $false
}

function Wait-LiveHealthy {
  param([int]$Attempts = 18)
  for ($i = 1; $i -le $Attempts; $i++) {
    Start-Sleep -Seconds 10
    try {
      $response = Invoke-WebRequest -Uri $liveHealth -UseBasicParsing -TimeoutSec 20
      if ($response.StatusCode -eq 200 -and $response.Content -match '"status"\s*:\s*"ok"') {
        Write-UpLog "Live health is OK."
        return $true
      }
    } catch {
      # Vercel keeps serving the previous deployment while the new one builds.
    }
  }
  Write-UpLog "Live health did not become OK in time; check the Vercel deployment."
  return $false
}

function Test-LocalApiHealthy {
  try {
    $response = Invoke-WebRequest -Uri "http://localhost:3002/api/health" -UseBasicParsing -TimeoutSec 5
    return ($response.StatusCode -eq 200 -and $response.Content -match '"status"\s*:\s*"ok"')
  } catch {
    return $false
  }
}

function Test-TunnelProcessRunning {
  $pidFile = Join-Path $stateDir "tunnel.pid"
  $text = (Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue).Trim()
  if (-not ($text -match "^\d+$")) { return $false }
  return [bool](Get-Process -Id ([int]$text) -ErrorAction SilentlyContinue)
}

function Test-TunnelHealthy([string]$PublicUrl) {
  if (-not $PublicUrl) { return $false }
  try {
    $response = Invoke-WebRequest -Uri "$PublicUrl/api/health" -UseBasicParsing -TimeoutSec 10
    return ($response.StatusCode -eq 200)
  } catch {
    return $false
  }
}

$lastSyncedUrl = ""
$cycle = 0
try {
  while ($true) {
    $cycle++
    $needStart = $Once
    if (-not $needStart) {
      if (-not (Test-LocalApiHealthy) -or -not (Test-TunnelProcessRunning)) {
        Write-UpLog "API or tunnel is down; running start.ps1."
        $needStart = $true
      } elseif ($cycle % 10 -eq 0) {
        # Deep probe every ~5 minutes: a tunnel process can be alive while the
        # edge connection is broken. Do not restart on a single failed request.
        $currentUrl = (Get-Content -LiteralPath $tunnelUrlFile -Raw -ErrorAction SilentlyContinue).Trim()
        if (-not (Test-TunnelHealthy $currentUrl)) {
          Write-UpLog "Tunnel health probe failed; running start.ps1."
          $needStart = $true
        }
      }
    }

    if ($needStart -and -not (Invoke-StartScript)) {
      Write-UpLog "start.ps1 failed; see $stateDir for the API/tunnel logs."
      if ($Once) { exit 1 }
      Start-Sleep -Seconds $IntervalSeconds
      continue
    }

    $PublicUrl = (Get-Content -LiteralPath $tunnelUrlFile -Raw -ErrorAction SilentlyContinue).Trim()
    if ($PublicUrl -and $PublicUrl -ne $lastSyncedUrl) {
      if (Sync-VercelFallback $PublicUrl) {
        $lastSyncedUrl = $PublicUrl
        [void](Wait-LiveHealthy)
      }
    }

    if ($Once) { break }
    Start-Sleep -Seconds $IntervalSeconds
  }
} finally {
  if ($Watch -and (Test-Path $lockFile)) {
    $held = (Get-Content -LiteralPath $lockFile -Raw -ErrorAction SilentlyContinue).Trim()
    if ($held -eq "$PID") { Remove-Item -LiteralPath $lockFile -Force -ErrorAction SilentlyContinue }
  }
}

exit 0
