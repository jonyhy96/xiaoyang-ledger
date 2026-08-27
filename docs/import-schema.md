# 手机账单导入协议

完整示例见 `examples/sample-ledger.json`。金额统一使用人民币分。

## 顶层字段

| 字段               | 说明                             |
| ------------------ | -------------------------------- |
| `schemaVersion`    | 当前固定为 `1`                   |
| `month`            | `YYYY-MM`                        |
| `collectedThrough` | 该月内的采集截止日期             |
| `sources`          | 已检查的来源标识                 |
| `summary`          | 行数和金额核对结果               |
| `transactions`     | 已发生且去重后的资金事件         |
| `duplicates`       | 银行或支付平台镜像，不重复计金额 |
| `pending`          | 尚未发生的待扣项目               |
| `excluded`         | 零元、展示性或不属于现金流的记录 |

## 交易字段

```json
{
  "externalId": "2026-08:wechat:out:stable-id",
  "occurredAt": "2026-08-20 12:30",
  "type": "expense",
  "direction": "out",
  "category": "餐饮",
  "amountCents": 3280,
  "source": "wechat",
  "note": "美团外卖补充的商户与商品说明",
  "dataQuality": "confirmed"
}
```

`externalId` 优先使用 App 流水号。看不到流水号时，用来源、时间、金额、交易对象与内容生成 SHA-256 摘要。相同 `externalId` 的金额、方向、时间和类型属于不可变字段，发生变化时整批导入会停止。

## 类型

| 类型             | 方向          | 用途                             |
| ---------------- | ------------- | -------------------------------- |
| `income`         | `in`          | 工资或其他真正增加家庭资产的收入 |
| `expense`        | `out`         | 商品或服务消费                   |
| `refund`         | `in`          | 退款或报销                       |
| `transfer`       | `in` 或 `out` | 家庭账户间划转，不计净结余       |
| `debt_payment`   | `out`         | 贷款已扣但本息未拆               |
| `debt_principal` | `out`         | 已确认的贷款本金                 |
| `debt_interest`  | `out`         | 已确认的贷款利息                 |

投资交易不是本项目的数据类型。

## 去重规则

1. 微信或支付宝有完整商户和时间时，以支付平台为主记录。
2. 银行侧同金额、相近时间且交易对象对应的扣款或退款放入 `duplicates`。
3. 房贷、车贷、工资和银行直接刷卡等银行独有记录保留为主交易。
4. 抖音、闲鱼、美团外卖等订单 App 只补充内容，不单独计金额。
5. 待扣贷款或信用卡项目放入 `pending`，发生后才进入 `transactions`。

## 汇总校验

- `sourceRecordCount` 必须等于四个明细数组的总长度
- `uniqueRecordCount` 必须等于 `transactions` 长度
- 流入、流出、重复和待扣金额必须能分别由对应数组重新计算得到
- 每条 `transactions` 的日期必须属于 `month`
- 同一文件内不允许重复 `externalId`
