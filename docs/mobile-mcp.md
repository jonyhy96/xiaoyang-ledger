# Mobile MCP 接入

## 前置条件

- Windows 10 或 11
- Node.js 22 或更高版本
- Codex 桌面版或 Codex CLI
- Android Platform Tools
- Android 手机已开启开发者选项与 USB 调试

## 安装

```powershell
& .\scripts\install-mobile-mcp.ps1
adb devices
```

状态必须是 `device`。出现 `unauthorized` 时，请在手机上确认 USB 调试授权；出现 `offline` 时先重新连接设备。

安装脚本执行两件事：

1. 使用 Codex CLI 配置 `@mobilenext/mobile-mcp@latest`，同时关闭匿名遥测。
2. 把仓库中的 `xiaoyang-mobile-sync` Skill 复制到当前用户的 Codex Skill 目录。

## 手动采集

在仓库根目录启动 Codex，然后输入：

```text
使用 xiaoyang-mobile-sync 采集 2026-08 的账单并导入小羊账本
```

银行 App 可能要求人脸、指纹或密码。Agent 会暂停并请求你在手机上操作，不能也不会绕过验证。

## 自动插线模式

先测试触发判断，不运行 Codex：

```powershell
& .\scripts\watch-phone.ps1 -Once -TestOnly -TreatConnectedAsNew
```

确认结果只有一台授权设备并且 `wouldTrigger` 为 `true` 后，注册计划任务：

```powershell
& .\scripts\install-phone-watcher.ps1 -IUnderstandReadOnlyBoundary
```

监听器启动时已经连接的手机不会立刻触发。请先拔出，再重新插入。默认每 10 秒检查一次，同一连接只运行一次，并有 30 分钟冷却和 25 分钟超时。

## 安全提示

Mobile MCP 可以操作真实设备。请核对 Agent 调用的工具，优先使用专门用于自动化的设备，并保持 Mobile MCP 为最新修复版本。原始项目的安全说明也建议用户检查 Agent 工具调用与设备权限边界。

上游项目：<https://github.com/mobile-next/mobile-mcp>
