import { createHash, randomUUID } from "node:crypto";
import { db, backupDatabase } from "./db.mjs";
import { parseLedgerImport } from "./import-schema.mjs";

const immutableKeys = ["amount_cents", "direction", "occurred_at", "type"];

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function rowForTransaction(transaction) {
  return {
    external_id: transaction.externalId,
    occurred_at: transaction.occurredAt,
    type: transaction.type,
    direction: transaction.direction,
    category: transaction.category,
    amount_cents: transaction.amountCents,
    source: transaction.source,
    note: transaction.note,
    data_quality: transaction.dataQuality,
  };
}

export function previewImport(input) {
  const ledger = parseLedgerImport(input);
  const existingStatement =
    db.prepare(`SELECT external_id, occurred_at, type, direction, category, amount_cents, source, note, data_quality
    FROM transactions WHERE external_id = ?`);
  const preview = {
    wouldInsert: 0,
    wouldUpdate: 0,
    unchanged: 0,
    conflicts: [],
  };

  for (const transaction of ledger.transactions) {
    const next = rowForTransaction(transaction);
    const current = existingStatement.get(transaction.externalId);
    if (!current) {
      preview.wouldInsert += 1;
      continue;
    }
    const conflictFields = immutableKeys.filter(
      (key) => current[key] !== next[key],
    );
    if (conflictFields.length > 0) {
      preview.conflicts.push({
        externalId: transaction.externalId,
        fields: conflictFields,
      });
      continue;
    }
    const changed = ["category", "source", "note", "data_quality"].some(
      (key) => current[key] !== next[key],
    );
    if (changed) preview.wouldUpdate += 1;
    else preview.unchanged += 1;
  }

  return {
    ledger,
    ...preview,
    duplicateCount: ledger.duplicates.length,
    pendingCount: ledger.pending.length,
    excludedCount: ledger.excluded.length,
  };
}

export function applyImport(input) {
  const preview = previewImport(input);
  if (preview.conflicts.length > 0) {
    const error = new Error("发现 externalId 冲突，导入已停止");
    error.statusCode = 409;
    error.details = preview.conflicts;
    throw error;
  }

  const backupFile = backupDatabase();
  const digest = createHash("sha256")
    .update(JSON.stringify(preview.ledger))
    .digest("hex");
  const batchId = `batch:${preview.ledger.month}:${digest.slice(0, 24)}`;
  const find = db.prepare(
    "SELECT id, category, source, note, data_quality FROM transactions WHERE external_id = ?",
  );
  const insert = db.prepare(`INSERT INTO transactions
    (id, external_id, occurred_at, type, direction, category, amount_cents, source, note, data_quality, import_batch_id)
    VALUES (@id, @external_id, @occurred_at, @type, @direction, @category, @amount_cents, @source, @note, @data_quality, @import_batch_id)`);
  const update =
    db.prepare(`UPDATE transactions SET category = @category, source = @source, note = @note,
    data_quality = @data_quality, import_batch_id = @import_batch_id, updated_at = CURRENT_TIMESTAMP WHERE external_id = @external_id`);
  const saveBatch = db.prepare(`INSERT INTO import_batches
    (id, month, collected_through, sources_json, source_record_count, unique_record_count, imported_record_count,
     inflow_cents, outflow_cents, duplicate_cents, pending_outflow_cents, duplicate_record_count,
     pending_record_count, excluded_record_count, details_json, file_digest)
    VALUES (@id, @month, @collected_through, @sources_json, @source_record_count, @unique_record_count,
     @imported_record_count, @inflow_cents, @outflow_cents, @duplicate_cents, @pending_outflow_cents,
     @duplicate_record_count, @pending_record_count, @excluded_record_count, @details_json, @file_digest)
    ON CONFLICT(id) DO UPDATE SET
      collected_through = excluded.collected_through,
      sources_json = excluded.sources_json,
      source_record_count = excluded.source_record_count,
      unique_record_count = excluded.unique_record_count,
      imported_record_count = excluded.imported_record_count,
      inflow_cents = excluded.inflow_cents,
      outflow_cents = excluded.outflow_cents,
      duplicate_cents = excluded.duplicate_cents,
      pending_outflow_cents = excluded.pending_outflow_cents,
      duplicate_record_count = excluded.duplicate_record_count,
      pending_record_count = excluded.pending_record_count,
      excluded_record_count = excluded.excluded_record_count,
      details_json = excluded.details_json`);

  const execute = db.transaction(() => {
    let inserted = 0;
    let updated = 0;
    for (const transaction of preview.ledger.transactions) {
      const row = {
        ...rowForTransaction(transaction),
        import_batch_id: batchId,
      };
      const current = find.get(transaction.externalId);
      if (!current) {
        insert.run({ ...row, id: randomUUID() });
        inserted += 1;
      } else if (
        ["category", "source", "note", "data_quality"].some(
          (key) => current[key] !== row[key],
        )
      ) {
        update.run(row);
        updated += 1;
      }
    }
    saveBatch.run({
      id: batchId,
      month: preview.ledger.month,
      collected_through: preview.ledger.collectedThrough,
      sources_json: JSON.stringify(preview.ledger.sources),
      source_record_count: preview.ledger.summary.sourceRecordCount,
      unique_record_count: preview.ledger.summary.uniqueRecordCount,
      imported_record_count: inserted + updated,
      inflow_cents: preview.ledger.summary.uniqueInflowCents,
      outflow_cents: preview.ledger.summary.uniqueOutflowCents,
      duplicate_cents: preview.ledger.summary.duplicateCents,
      pending_outflow_cents: preview.ledger.summary.pendingOutflowCents,
      duplicate_record_count: preview.ledger.duplicates.length,
      pending_record_count: preview.ledger.pending.length,
      excluded_record_count: preview.ledger.excluded.length,
      details_json: JSON.stringify({
        duplicates: preview.ledger.duplicates,
        pending: preview.ledger.pending,
        excluded: preview.ledger.excluded,
      }),
      file_digest: digest,
    });
    return { inserted, updated };
  });

  return { ...execute(), batchId, backupFile, month: preview.ledger.month };
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

export function getLedger(month = currentMonth()) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("月份格式不正确");
  const transactions = db
    .prepare(
      `SELECT id, external_id AS externalId, occurred_at AS occurredAt, type, direction,
    category, amount_cents AS amountCents, source, note, data_quality AS dataQuality, import_batch_id AS importBatchId
    FROM transactions WHERE substr(occurred_at, 1, 7) = ? ORDER BY occurred_at DESC, created_at DESC`,
    )
    .all(month);
  const monthRows = db
    .prepare(
      `SELECT DISTINCT substr(occurred_at, 1, 7) AS month FROM transactions
    UNION SELECT DISTINCT month FROM import_batches ORDER BY month DESC`,
    )
    .all()
    .map((row) => row.month)
    .filter(Boolean);
  const importRows = db
    .prepare(
      `SELECT id, month, collected_through AS collectedThrough, sources_json AS sourcesJson,
    source_record_count AS sourceRecordCount, unique_record_count AS uniqueRecordCount,
    imported_record_count AS importedRecordCount, inflow_cents AS inflowCents, outflow_cents AS outflowCents,
    duplicate_cents AS duplicateCents, pending_outflow_cents AS pendingOutflowCents,
    duplicate_record_count AS duplicateRecordCount, pending_record_count AS pendingRecordCount,
    excluded_record_count AS excludedRecordCount, details_json AS detailsJson, created_at AS createdAt
    FROM import_batches WHERE month = ? ORDER BY created_at DESC LIMIT 12`,
    )
    .all(month)
    .map((row) => ({
      ...row,
      sources: parseJson(row.sourcesJson, []),
      details: parseJson(row.detailsJson, {
        duplicates: [],
        pending: [],
        excluded: [],
      }),
      sourcesJson: undefined,
      detailsJson: undefined,
    }));
  const summary = transactions.reduce(
    (totals, row) => {
      totals.recordCount += 1;
      if (row.type === "income") totals.inflowCents += row.amountCents;
      if (row.type === "refund") {
        totals.inflowCents += row.amountCents;
        totals.refundCents += row.amountCents;
      }
      if (
        ["expense", "debt_payment", "debt_principal", "debt_interest"].includes(
          row.type,
        )
      ) {
        totals.outflowCents += row.amountCents;
      }
      if (
        ["debt_payment", "debt_principal", "debt_interest"].includes(row.type)
      )
        totals.debtPaymentCents += row.amountCents;
      if (row.type === "transfer" && row.direction === "in")
        totals.transferInCents += row.amountCents;
      if (row.type === "transfer" && row.direction === "out")
        totals.transferOutCents += row.amountCents;
      return totals;
    },
    {
      recordCount: 0,
      inflowCents: 0,
      outflowCents: 0,
      refundCents: 0,
      debtPaymentCents: 0,
      transferInCents: 0,
      transferOutCents: 0,
    },
  );
  const latestImport = importRows[0] || null;
  const sources = new Map();
  for (const row of transactions) {
    const item = sources.get(row.source) || {
      source: row.source,
      count: 0,
      inflowCents: 0,
      outflowCents: 0,
    };
    item.count += 1;
    if (row.direction === "in") item.inflowCents += row.amountCents;
    else item.outflowCents += row.amountCents;
    sources.set(row.source, item);
  }
  return {
    month,
    availableMonths: monthRows.length > 0 ? monthRows : [month],
    summary: {
      ...summary,
      netIncomeCents: summary.inflowCents - summary.outflowCents,
      pendingOutflowCents: latestImport?.pendingOutflowCents || 0,
    },
    transactions,
    sourceSummary: [...sources.values()].sort((a, b) => b.count - a.count),
    imports: importRows,
    latestImport,
  };
}

export function addManualTransaction(input) {
  const allowedTypes = new Set([
    "income",
    "expense",
    "refund",
    "transfer",
    "debt_payment",
    "debt_principal",
    "debt_interest",
  ]);
  const type = String(input.type || "");
  const direction = String(input.direction || "");
  const occurredAt = String(input.occurredAt || "").trim();
  const category = String(input.category || "").trim();
  const note = String(input.note || "").trim();
  const amountCents = Number(input.amountCents);
  if (!allowedTypes.has(type)) throw new Error("流水类型不正确");
  if (!["in", "out"].includes(direction)) throw new Error("资金方向不正确");
  if (!/^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?$/.test(occurredAt))
    throw new Error("发生时间格式不正确");
  if (!category || category.length > 80)
    throw new Error("分类不能为空且不能超过 80 个字符");
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0)
    throw new Error("金额必须是正整数分");
  if (["income", "refund"].includes(type) && direction !== "in")
    throw new Error("该流水类型必须是流入");
  if (
    ["expense", "debt_payment", "debt_principal", "debt_interest"].includes(
      type,
    ) &&
    direction !== "out"
  )
    throw new Error("该流水类型必须是流出");
  const id = randomUUID();
  db.prepare(
    `INSERT INTO transactions
    (id, occurred_at, type, direction, category, amount_cents, source, note, data_quality)
    VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, 'confirmed')`,
  ).run(
    id,
    occurredAt,
    type,
    direction,
    category,
    amountCents,
    note.slice(0, 500),
  );
  return { id };
}

export function deleteTransaction(id) {
  const result = db.prepare("DELETE FROM transactions WHERE id = ?").run(id);
  if (result.changes === 0) {
    const error = new Error("流水不存在");
    error.statusCode = 404;
    throw error;
  }
  return { deleted: true };
}

export function exportLedger(month) {
  return getLedger(month);
}
