[CmdletBinding()]
param(
  [string]$TaskName = "XiaoyangLedgerLocalApp",
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [switch]$IUnderstandLocalService
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
if (-not $IUnderstandLocalService) {
  throw "此操作会注册当前用户登录时启动的本地服务。确认后加参数 -IUnderstandLocalService 重新运行。"
}

$resolvedProject = (Resolve-Path -LiteralPath $ProjectRoot).Path
$entry = Join-Path $resolvedProject "server\index.mjs"
$dist = Join-Path $resolvedProject "dist\index.html"
if (-not (Test-Path -LiteralPath $entry)) { throw "服务入口不存在：$entry" }
if (-not (Test-Path -LiteralPath $dist)) { throw "尚未构建前端，请先运行 npm run build" }
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { throw "未找到 Node.js" }

$userId = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $node.Source -Argument "`"$entry`" --production" -WorkingDirectory $resolvedProject
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
$principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description "Run Xiaoyang Ledger on 127.0.0.1 after user logon." -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Get-ScheduledTask -TaskName $TaskName | Select-Object TaskName, State
