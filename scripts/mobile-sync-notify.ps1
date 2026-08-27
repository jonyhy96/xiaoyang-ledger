[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Message,
  [int]$TimeoutSeconds = 120
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$shell = New-Object -ComObject WScript.Shell
$null = $shell.Popup($Message, $TimeoutSeconds, "小羊账本手机采集", 64)
