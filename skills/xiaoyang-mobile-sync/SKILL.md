---
name: xiaoyang-mobile-sync
description: Collect a requested month of financial records from one user-authorized Android phone through Mobile MCP, reconcile payment and bank mirrors, enrich uniquely matched payment rows with order details, then dry-run and import the verified JSON into the local Xiaoyang Ledger project.
---

# 小羊账本手机同步

只在用户明确要求采集、同步或导入手机账单时使用。开始前必须读取 [references/import-schema.md](references/import-schema.md) 和 [references/safety.md](references/safety.md)。

## 项目定位

先确认当前目录的 `package.json` 名称是 `xiaoyang-ledger`，并且存在 `scripts/import-ledger.mjs`。如果不满足，停止并说明需要在小羊账本仓库根目录运行。

私有文件固定写入：

- 采集 JSON：`.private/mobile-imports/<YYYY-MM>-mobile-ledger.json`
- 同步日志：`.private/mobile-sync/`
- 数据库与备份：由项目在 `.private/` 内管理

这些路径已经被 Git 忽略。不得把真实流水、截图、账号、卡号、余额或设备序列号写入仓库目录的其他位置。

## 固定顺序

1. 用 Mobile MCP 列出设备，只接受恰好一台状态正常且已授权的 Android 设备。
2. 先检查最可能需要人工验证的银行 App。遇到人脸、指纹或密码页时立即提醒用户，由用户亲自在手机上完成；最多等待 2 分钟，然后跳过该 App 继续。
3. 检查微信和支付宝的支出、流入与退款。
4. 检查抖音、闲鱼和美团外卖等订单 App。订单 App 只能补充商户、商品和服务内容，不能形成第二笔资金流水。
5. 微信或支付宝的明确订单作为主流水；银行侧同金额、相近时间且交易对象对应的记录放入 `duplicates`。房贷、车贷、工资和银行直接刷卡等银行独有记录保留为主流水。
6. 尚未发生的房贷、车贷或信用卡扣款放入 `pending`，不得提前计入流出。
7. 生成规范 JSON，核对每个来源的行数与金额。无法解释的差额必须列为未解决项，不得猜测。
8. 先干跑：

   ```powershell
   node scripts/import-ledger.mjs --input ".private/mobile-imports/<YYYY-MM>-mobile-ledger.json" --dry-run
   ```

9. 只有干跑无冲突且用户请求包含“记录、导入、同步”时才正式写入：

   ```powershell
   node scripts/import-ledger.mjs --input ".private/mobile-imports/<YYYY-MM>-mobile-ledger.json" --apply
   ```

10. 再次干跑，必须看到 `wouldInsert: 0`、`wouldUpdate: 0`，证明重复执行不会新增或改写记录。

## 完成报告

报告采集月份、截止日期、新增数、更新数、流入、流出、退款、贷款扣款、去重金额、待扣金额、每个订单 App 补充的内容数、未解决差额和未完成 App。不要把退款、本人账户互转或公积金划转统称为收入。
