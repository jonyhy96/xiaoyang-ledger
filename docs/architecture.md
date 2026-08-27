# 架构说明

## 设计目标

小羊账本是一套本地优先、单用户、自托管的现金流系统。它不直接嵌入银行 SDK，也不保存登录凭据。手机采集和账本写入被有意拆开，中间使用可以人工检查的 JSON 文件。

## 组件

### Web 应用

- React 与 Vite 构建界面
- Express 提供本地 API 和生产静态文件
- 服务默认绑定 `127.0.0.1:3010`

### 数据库

- SQLite 文件位于 `.private/xiaoyang-ledger.sqlite`
- 每次正式导入前先执行 WAL checkpoint，再复制一份数据库到 `.private/backups/`
- `transactions.external_id` 有唯一索引
- 重复导入相同文件不会增加流水

### Mobile MCP 与 Codex

- Mobile MCP 负责设备查看、UI 读取、截图辅助定位与交互
- `xiaoyang-mobile-sync` Skill 规定 App 顺序、人工验证、去重和停止条件
- 采集结果只能写入 `.private/mobile-imports/`
- 账本导入器重新校验所有字段，不信任 Agent 输出

## 信任边界

```text
手机和银行 App                  高敏感
Mobile MCP 当前设备会话          高权限，短生命周期
采集 JSON                       中敏感，仅本机私有目录
导入校验与 SQLite                本地可信边界
前端月度视图                     只读取本地 API
Git 仓库                         公开，不得含任何真实数据
```

## 现金流口径

- `income` 与 `refund` 进入流入
- `expense` 与三类贷款付款进入流出
- `transfer` 单列，不影响月度净结余
- 净结余等于流入减去消费与贷款付款
- 待扣项目不计入实际流出
- 银行镜像只保存在导入批次详情中，不形成第二条交易

## 不包含的能力

- 股票、基金、证券持仓或收益
- 支付、转账、确认收货或银行账户管理
- 云同步和多用户认证
- 绕过人脸、指纹、短信码或密码
