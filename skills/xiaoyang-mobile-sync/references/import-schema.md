# 导入协议

金额统一使用人民币分。`transactions` 只包含已经发生且去重后的资金事件。

允许的交易类型：

- `income`：真正增加当月可支配资产的收入
- `expense`：商品或服务消费
- `refund`：退款或报销流入
- `transfer`：本人或家庭账户之间划转，不计入净结余
- `debt_payment`：贷款已扣但本息未拆
- `debt_principal`：明确的贷款本金
- `debt_interest`：明确的贷款利息

不支持股票、基金、证券持仓或投资交易。遇到此类记录时从本项目导入中排除，并在报告里说明。

完整字段与示例见仓库根目录 `docs/import-schema.md` 和 `examples/sample-ledger.json`。`externalId` 必须稳定且唯一；看不到流水号时，用来源、时间、金额、交易对象与内容生成 SHA-256 摘要。
