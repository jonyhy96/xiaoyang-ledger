import { z } from "zod";

export const transactionTypes = [
  "income",
  "expense",
  "refund",
  "transfer",
  "debt_payment",
  "debt_principal",
  "debt_interest",
];

const money = z.number().int().positive().max(9_000_000_000_000);
const source = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9_]+$/);
const externalId = z.string().trim().min(6).max(220);
const occurredAt = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?$/);

const baseRecord = z
  .object({
    externalId,
    occurredAt,
    source,
    amountCents: money,
    note: z.string().trim().max(500).default(""),
  })
  .strict();

const transaction = baseRecord
  .extend({
    type: z.enum(transactionTypes),
    direction: z.enum(["in", "out"]),
    category: z.string().trim().min(1).max(80),
    dataQuality: z.enum(["confirmed", "estimated"]).default("confirmed"),
  })
  .strict();

const summary = z
  .object({
    sourceRecordCount: z.number().int().nonnegative(),
    uniqueRecordCount: z.number().int().nonnegative(),
    uniqueInflowCents: z.number().int().nonnegative(),
    uniqueOutflowCents: z.number().int().nonnegative(),
    duplicateCents: z.number().int().nonnegative(),
    pendingOutflowCents: z.number().int().nonnegative(),
  })
  .strict();

export const ledgerImportSchema = z
  .object({
    schemaVersion: z.literal(1),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    collectedThrough: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ownerEmail: z.string().email().optional(),
    sources: z.array(source).min(1).max(30),
    summary,
    transactions: z.array(transaction).max(20_000),
    duplicates: z.array(baseRecord).max(20_000).default([]),
    pending: z.array(baseRecord).max(2_000).default([]),
    excluded: z.array(baseRecord).max(5_000).default([]),
  })
  .strict()
  .superRefine((ledger, context) => {
    if (!ledger.collectedThrough.startsWith(`${ledger.month}-`)) {
      context.addIssue({
        code: "custom",
        path: ["collectedThrough"],
        message: "采集截止日必须属于导入月份",
      });
    }

    const allRecords = [
      ledger.transactions,
      ledger.duplicates,
      ledger.pending,
      ledger.excluded,
    ].flat();
    if (ledger.summary.sourceRecordCount !== allRecords.length) {
      context.addIssue({
        code: "custom",
        path: ["summary", "sourceRecordCount"],
        message: "来源记录数与各明细数组总数不一致",
      });
    }
    if (ledger.summary.uniqueRecordCount !== ledger.transactions.length) {
      context.addIssue({
        code: "custom",
        path: ["summary", "uniqueRecordCount"],
        message: "去重记录数与 transactions 数量不一致",
      });
    }

    const inflow = ledger.transactions
      .filter((row) => row.direction === "in")
      .reduce((sum, row) => sum + row.amountCents, 0);
    const outflow = ledger.transactions
      .filter((row) => row.direction === "out")
      .reduce((sum, row) => sum + row.amountCents, 0);
    const duplicate = ledger.duplicates.reduce(
      (sum, row) => sum + row.amountCents,
      0,
    );
    const pending = ledger.pending.reduce(
      (sum, row) => sum + row.amountCents,
      0,
    );
    if (ledger.summary.uniqueInflowCents !== inflow) {
      context.addIssue({
        code: "custom",
        path: ["summary", "uniqueInflowCents"],
        message: "去重流入金额与 transactions 不一致",
      });
    }
    if (ledger.summary.uniqueOutflowCents !== outflow) {
      context.addIssue({
        code: "custom",
        path: ["summary", "uniqueOutflowCents"],
        message: "去重流出金额与 transactions 不一致",
      });
    }
    if (ledger.summary.duplicateCents !== duplicate) {
      context.addIssue({
        code: "custom",
        path: ["summary", "duplicateCents"],
        message: "重复金额与 duplicates 不一致",
      });
    }
    if (ledger.summary.pendingOutflowCents !== pending) {
      context.addIssue({
        code: "custom",
        path: ["summary", "pendingOutflowCents"],
        message: "待扣金额与 pending 不一致",
      });
    }

    const ids = new Set();
    for (const [index, row] of ledger.transactions.entries()) {
      if (!row.occurredAt.startsWith(`${ledger.month}-`)) {
        context.addIssue({
          code: "custom",
          path: ["transactions", index, "occurredAt"],
          message: "交易时间必须属于导入月份",
        });
      }
      if (ids.has(row.externalId)) {
        context.addIssue({
          code: "custom",
          path: ["transactions", index, "externalId"],
          message: "同一文件中 externalId 重复",
        });
      }
      ids.add(row.externalId);
      if (["income", "refund"].includes(row.type) && row.direction !== "in") {
        context.addIssue({
          code: "custom",
          path: ["transactions", index, "direction"],
          message: "该类型必须是流入",
        });
      }
      if (
        ["expense", "debt_payment", "debt_principal", "debt_interest"].includes(
          row.type,
        ) &&
        row.direction !== "out"
      ) {
        context.addIssue({
          code: "custom",
          path: ["transactions", index, "direction"],
          message: "该类型必须是流出",
        });
      }
    }
  });

export function parseLedgerImport(input) {
  return ledgerImportSchema.parse(input);
}

export function formatValidationError(error) {
  if (!(error instanceof z.ZodError))
    return error instanceof Error ? error.message : "账单格式不正确";
  return error.issues
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join("；");
}
