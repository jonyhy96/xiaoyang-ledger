# 小羊账本 Xiaoyang Ledger

把 Android 手机插到电脑上，让 Codex 与 Mobile MCP 只读采集账单，再把核对后的结果写入本地账本。

小羊账本只关注家庭现金流：收入、消费、退款、账户转账、房贷、车贷、待扣项目和月度净结余。项目不包含股票、基金、持仓分析或投资建议。

## 为什么做这个项目

传统记账软件要求逐笔手填，也很难同时核对微信、支付宝和银行卡。小羊账本把流程拆成两个可以审计的部分：

1. Mobile MCP 在用户授权的手机上读取账单。
2. 本地系统严格校验 JSON、去重、备份并写入 SQLite。

采集失败不会污染账本。验证不完整、方向不明确或金额冲突时，系统会停止正式导入。

## 已实现

- 本地 SQLite，默认只监听 `127.0.0.1`
- 月度流入、流出、净结余、退款、贷款扣款和待扣项目
- 微信、支付宝、建行、招行与订单 App 来源核对
- 完整消费明细、关键词筛选、来源筛选、方向筛选和金额排序
- 标准 JSON 导入预览
- `externalId` 幂等去重与不可变字段冲突保护
- 正式导入前自动备份数据库
- 手动补记与月度 JSON 导出
- 可安装的 Codex 采集 Skill
- 可选的 Windows 插线监听与开机自启脚本
- 示例数据，不包含任何真实个人流水

## 本地运行

要求：Node.js 22.13 或更高版本。

```powershell
git clone <your-repository-url>
cd xiaoyang-ledger
npm ci
npm run dev
```

打开 <http://127.0.0.1:3010>。

生产模式：

```powershell
npm run build
npm start
```

数据库、备份和手机采集日志写入 `.private/`，该目录不会被 Git 跟踪。

## 先体验示例数据

```powershell
node scripts/import-ledger.mjs --input examples/sample-ledger.json --dry-run
node scripts/import-ledger.mjs --input examples/sample-ledger.json --apply
node scripts/import-ledger.mjs --input examples/sample-ledger.json --dry-run
```

最后一次干跑应显示 `wouldInsert: 0` 和 `wouldUpdate: 0`。

## 连接 Mobile MCP

本项目不复制或修改 Mobile MCP。安装脚本会按官方方式配置 `@mobilenext/mobile-mcp@latest`，并把仓库中的采集 Skill 安装到 Codex：

```powershell
& .\scripts\install-mobile-mcp.ps1
adb devices
```

确认设备状态为 `device` 后，在 Codex 中说：

```text
使用 xiaoyang-mobile-sync 采集本月账单并导入小羊账本
```

详细说明见 [Mobile MCP 接入文档](docs/mobile-mcp.md)。

## 可选自动化

自动模式不是默认开启的。请先阅读 [隐私与安全模型](docs/privacy.md)。

```powershell
# 本地 Web 服务开机自启
& .\scripts\install-app-autostart.ps1 -IUnderstandLocalService

# 手机插入后触发只读账单采集
& .\scripts\install-phone-watcher.ps1 -IUnderstandReadOnlyBoundary
```

监听器只在从无设备切换到恰好一台已授权设备时触发，并设置冷却与超时。需要人脸、指纹或密码时必须由用户本人操作手机。

## 架构

```text
Android phone
    |
    | Mobile MCP, read-only workflow
    v
Codex + xiaoyang-mobile-sync Skill
    |
    | normalized JSON in .private/mobile-imports
    v
preview -> reconcile -> backup -> idempotent import
    |
    v
local SQLite -> Xiaoyang Ledger web UI
```

更多信息见 [架构说明](docs/architecture.md) 与 [导入协议](docs/import-schema.md)。

## 安全说明

Mobile MCP 可以控制真实设备。请检查 Agent 调用的工具，保持手机解锁，并优先使用专门用于自动化的设备。小羊账本的 Skill 明确禁止支付、转账、确认收货、解绑银行卡、修改账户或绕过验证。

项目只依赖 Mobile MCP 的公开 npm 包，不包含其源代码。Mobile MCP 由 Mobile Next 维护，采用 Apache-2.0 许可证。本项目采用 MIT 许可证。

## 开发

```powershell
npm run test
npm run build
npm run lint
```

提交代码前推荐运行：

```powershell
npm run check
```

## 贡献与安全问题

- 普通问题和功能建议见 [CONTRIBUTING.md](CONTRIBUTING.md)
- 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告
- 第三方 App 与银行 Logo 见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- 许可证见 [LICENSE](LICENSE)
