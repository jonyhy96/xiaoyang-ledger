[CmdletBinding()]
param(
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [int]$PollSeconds = 10,
  [int]$CooldownMinutes = 30,
  [int]$RunTimeoutMinutes = 25,
  [switch]$Once,
  [switch]$TestOnly,
  [switch]$TreatConnectedAsNew
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$privateDir = Join-Path $ProjectRoot ".private\mobile-sync"
$statePath = Join-Path $privateDir "watcher-state.json"
$logPath = Join-Path $privateDir "watcher.log"
$notifyScript = Join-Path $ProjectRoot "scripts\mobile-sync-notify.ps1"
$skillPath = Join-Path $ProjectRoot "skills\xiaoyang-mobile-sync\SKILL.md"
New-Item -ItemType Directory -Path $privateDir -Force | Out-Null

function Write-WatcherLog([string]$Message) {
  Add-Content -LiteralPath $logPath -Encoding utf8 -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message"
}

function Resolve-AdbPath {
  $command = Get-Command adb.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $wingetRoot = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages"
  if (Test-Path -LiteralPath $wingetRoot) {
    $package = Get-ChildItem -LiteralPath $wingetRoot -Directory -Filter "Google.PlatformTools_*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($package) {
      $candidate = Join-Path $package.FullName "platform-tools\adb.exe"
      if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
  }
  throw "未找到 ADB"
}

function Resolve-CodexPath {
  $stable = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\bin\codex.exe"
  if (Test-Path -LiteralPath $stable) { return $stable }
  $command = Get-Command codex.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  throw "未找到 Codex CLI"
}

function Get-AndroidDevices([string]$AdbPath) {
  $rows = @()
  foreach ($line in (& $AdbPath devices 2>&1)) {
    $text = [string]$line
    if ($text -match '^([^\s]+)\s+(device|unauthorized|offline)\b') {
      $rows += [pscustomobject]@{ Serial = $Matches[1]; State = $Matches[2] }
    }
  }
  return @($rows)
}

function Get-DeviceLabel([string]$Serial) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Serial)
  $hash = [System.Security.Cryptography.SHA256]::HashData($bytes)
  return ([Convert]::ToHexString($hash)).Substring(0, 10).ToLowerInvariant()
}

function Show-Notice([string]$Message, [int]$TimeoutSeconds = 12) {
  if (-not (Test-Path -LiteralPath $notifyScript)) { return }
  try { & $notifyScript -Message $Message -TimeoutSeconds $TimeoutSeconds | Out-Null }
  catch { Write-WatcherLog "通知失败：$($_.Exception.Message)" }
}

function Save-WatcherState([string]$DeviceLabel, [string]$Status, [int]$ExitCode, [datetime]$TriggeredAt) {
  [pscustomobject]@{
    lastDevice = $DeviceLabel
    lastStatus = $Status
    lastExitCode = $ExitCode
    lastTriggerAt = $TriggeredAt.ToString("o")
    updatedAt = (Get-Date).ToString("o")
  } | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding utf8
}

function Invoke-MobileFinanceSync([string]$CodexPath, [string]$Serial) {
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $promptPath = Join-Path $privateDir "$stamp-prompt.txt"
  $stdoutPath = Join-Path $privateDir "$stamp-stdout.log"
  $stderrPath = Join-Path $privateDir "$stamp-stderr.log"
  $lastMessagePath = Join-Path $privateDir "latest-result.txt"
  $month = Get-Date -Format "yyyy-MM"
  $prompt = @'
Read and follow the Xiaoyang Ledger mobile collection skill at __SKILL__. Collect month __MONTH__ from the single authorized Android device __SERIAL__. This is a user-authorized read-only finance collection. Process bank apps that may need human verification first, then payment apps, then order apps used only to enrich uniquely matched payment records. Never pay, transfer, confirm receipt, change account settings, bypass authentication, or retain credentials, full card or phone numbers, balances, or raw screenshots. Generate the normalized JSON under .private/mobile-imports, run a dry-run, apply only when validation has no unresolved conflicts, and run a second dry-run to prove idempotency. Report incomplete apps and unexplained differences instead of guessing.
'@
  $prompt = $prompt.Replace("__SKILL__", $skillPath).Replace("__MONTH__", $month).Replace("__SERIAL__", $Serial)
  Set-Content -LiteralPath $promptPath -Value $prompt -Encoding utf8
  $arguments = @(
    "-a", "never",
    "-c", 'mcp_servers.mobile-mcp.command="cmd.exe"',
    "-c", 'mcp_servers.mobile-mcp.args=["/d","/s","/c","npx","-y","@mobilenext/mobile-mcp@latest"]',
    "-c", 'mcp_servers.mobile-mcp.env.MOBILEMCP_DISABLE_TELEMETRY="1"',
    "exec", "--ephemeral", "--sandbox", "workspace-write", "--cd", $ProjectRoot,
    "--output-last-message", $lastMessagePath, "-"
  )
  $process = Start-Process -FilePath $CodexPath -ArgumentList $arguments -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardInput $promptPath -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
  if (-not $process.WaitForExit($RunTimeoutMinutes * 60 * 1000)) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    return 124
  }
  return $process.ExitCode
}

$adbPath = Resolve-AdbPath
$codexPath = Resolve-CodexPath
if (-not (Test-Path -LiteralPath $skillPath)) { throw "采集 Skill 不存在：$skillPath" }
$lastTriggerAt = [datetime]::MinValue
if (Test-Path -LiteralPath $statePath) {
  try {
    $savedState = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
    if ($savedState.lastTriggerAt) { $lastTriggerAt = [datetime]$savedState.lastTriggerAt }
  } catch { Write-WatcherLog "状态文件损坏，将在下次触发时替换" }
}

$initialAuthorized = @(Get-AndroidDevices $adbPath | Where-Object State -eq "device")
$wasConnected = (-not $TreatConnectedAsNew) -and $initialAuthorized.Count -gt 0
Write-WatcherLog "监听器已启动，轮询 ${PollSeconds}s，冷却 ${CooldownMinutes}m，初始已授权设备 $($initialAuthorized.Count) 台"

do {
  try {
    $devices = @(Get-AndroidDevices $adbPath)
    $authorized = @($devices | Where-Object State -eq "device")
    if ($TestOnly) {
      $wouldTrigger = $authorized.Count -eq 1 -and -not $wasConnected -and ((Get-Date) - $lastTriggerAt).TotalMinutes -ge $CooldownMinutes
      $deviceStates = @($devices | ForEach-Object { $_.State })
      [pscustomobject]@{adb = $adbPath; codex = $codexPath; deviceStates = $deviceStates; wouldTrigger = $wouldTrigger} | ConvertTo-Json -Depth 3
      break
    }
    if ($authorized.Count -eq 0) { $wasConnected = $false }
    elseif ($authorized.Count -gt 1) { $wasConnected = $true; Write-WatcherLog "检测到多台已授权设备，本轮不触发" }
    elseif (-not $wasConnected) {
      $serial = $authorized[0].Serial
      $deviceLabel = Get-DeviceLabel $serial
      $now = Get-Date
      if (($now - $lastTriggerAt).TotalMinutes -ge $CooldownMinutes) {
        $lastTriggerAt = $now
        Save-WatcherState -DeviceLabel $deviceLabel -Status "running" -ExitCode -1 -TriggeredAt $now
        Show-Notice -Message "手机已连接。采集会先处理可能需要验证的银行 App，请保持手机解锁。" -TimeoutSeconds 12
        $exitCode = Invoke-MobileFinanceSync -CodexPath $codexPath -Serial $serial
        $status = if ($exitCode -eq 0) { "completed" } elseif ($exitCode -eq 124) { "timeout" } else { "failed" }
        Save-WatcherState -DeviceLabel $deviceLabel -Status $status -ExitCode $exitCode -TriggeredAt $now
        Write-WatcherLog "设备 $deviceLabel 同步结束，状态 $status，退出码 $exitCode"
        $finishMessage = if ($exitCode -eq 0) { "账单采集与核对已结束，请打开小羊账本查看。" } else { "本次采集未完整结束，请查看 .private\mobile-sync 日志。" }
        Show-Notice -Message $finishMessage -TimeoutSeconds 15
      }
      $wasConnected = $true
    }
  } catch { Write-WatcherLog "监听循环错误：$($_.Exception.Message)" }
  if ($Once) { break }
  Start-Sleep -Seconds $PollSeconds
} while ($true)
