[CmdletBinding()]
param(
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot)
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Resolve-CodexPath {
  $stable = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\bin\codex.exe"
  if (Test-Path -LiteralPath $stable) { return $stable }
  $command = Get-Command codex.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $root = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\bin"
  if (Test-Path -LiteralPath $root) {
    $candidate = Get-ChildItem -LiteralPath $root -Recurse -Filter codex.exe -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($candidate) { return $candidate.FullName }
  }
  throw "未找到 Codex CLI。请先安装并启动一次 Codex 桌面版。"
}
function Resolve-CodexHome {
  if ($env:CODEX_HOME) { return $env:CODEX_HOME }
  return Join-Path $env:USERPROFILE ".codex"
}

$codex = Resolve-CodexPath
$codexHome = Resolve-CodexHome
$skillSource = Join-Path $ProjectRoot "skills\xiaoyang-mobile-sync"
$skillTarget = Join-Path $codexHome "skills\xiaoyang-mobile-sync"
if (-not (Test-Path -LiteralPath $skillSource)) { throw "仓库中的采集 Skill 不完整：$skillSource" }

& $codex mcp get mobile-mcp *> $null
$alreadyConfigured = $LASTEXITCODE -eq 0
if (-not $alreadyConfigured) {
  & $codex mcp add mobile-mcp --env MOBILEMCP_DISABLE_TELEMETRY=1 -- cmd.exe /d /s /c npx -y "@mobilenext/mobile-mcp@latest"
  if ($LASTEXITCODE -ne 0) { throw "Mobile MCP 配置失败" }
}

New-Item -ItemType Directory -Path (Split-Path -Parent $skillTarget) -Force | Out-Null
Copy-Item -LiteralPath $skillSource -Destination $skillTarget -Recurse -Force

$adb = Get-Command adb.exe -ErrorAction SilentlyContinue
[pscustomobject]@{
  Codex = $codex
  MobileMcp = if ($alreadyConfigured) { "AlreadyConfigured" } else { "Installed" }
  Skill = $skillTarget
  Adb = if ($adb) { $adb.Source } else { "NotFound" }
  Next = if ($adb) { "运行 adb devices，确认手机状态为 device" } else { "先安装 Android Platform Tools，再运行 adb devices" }
}
