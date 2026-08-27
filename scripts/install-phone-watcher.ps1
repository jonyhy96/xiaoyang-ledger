[CmdletBinding()]
param(
  [string]$TaskName = "XiaoyangLedgerPhoneWatcher",
  [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
  [switch]$IUnderstandReadOnlyBoundary
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
if (-not $IUnderstandReadOnlyBoundary) {
  throw "请确认自动任务只读账单且需要人工完成银行验证，然后加参数 -IUnderstandReadOnlyBoundary 重新运行。"
}

$watcher = Join-Path $PSScriptRoot "watch-phone.ps1"
if (-not (Test-Path -LiteralPath $watcher)) { throw "监听器不存在：$watcher" }
if (-not (Test-Path -LiteralPath $ProjectRoot)) { throw "项目不存在：$ProjectRoot" }
$pwsh = Get-Command pwsh.exe -ErrorAction SilentlyContinue
if (-not $pwsh) { throw "未找到 PowerShell 7" }

$resolvedProject = (Resolve-Path -LiteralPath $ProjectRoot).Path
$userId = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$taskArguments = "-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -File `"$watcher`" -ProjectRoot `"$resolvedProject`""
$action = New-ScheduledTaskAction -Execute $pwsh.Source -Argument $taskArguments -WorkingDirectory $resolvedProject
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
$principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description "Detect one authorized Android phone and run Xiaoyang Ledger read-only collection." -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Get-ScheduledTask -TaskName $TaskName | Select-Object TaskName, State
