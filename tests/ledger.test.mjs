import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const tempData = mkdtempSync(join(tmpdir(), "xiaoyang-ledger-test-"));
process.env.XIAOYANG_DATA_DIR = tempData;

const { parseLedgerImport } = await import("../server/import-schema.mjs");
const { applyImport, getLedger, previewImport } =
  await import("../server/ledger.mjs");
const sample = JSON.parse(
  readFileSync(
    new URL("../examples/sample-ledger.json", import.meta.url),
    "utf8",
  ),
);

test("sample import passes strict schema validation", () => {
  const result = parseLedgerImport(sample);
  assert.equal(result.transactions.length, 6);
  assert.equal(result.summary.uniqueOutflowCents, 463980);
});

test("investment transaction types are rejected at the data boundary", () => {
  const unsafe = structuredClone(sample);
  unsafe.transactions[0].type = "investment";
  assert.throws(() => parseLedgerImport(unsafe), /Invalid option/);
});

test("preview and apply are idempotent", () => {
  const firstPreview = previewImport(sample);
  assert.deepEqual(
    {
      insert: firstPreview.wouldInsert,
      update: firstPreview.wouldUpdate,
      same: firstPreview.unchanged,
    },
    { insert: 6, update: 0, same: 0 },
  );
  const firstApply = applyImport(sample);
  assert.equal(firstApply.inserted, 6);
  assert.equal(firstApply.updated, 0);

  const secondPreview = previewImport(sample);
  assert.deepEqual(
    {
      insert: secondPreview.wouldInsert,
      update: secondPreview.wouldUpdate,
      same: secondPreview.unchanged,
    },
    { insert: 0, update: 0, same: 6 },
  );
  const secondApply = applyImport(sample);
  assert.equal(secondApply.inserted, 0);
  assert.equal(secondApply.updated, 0);
});

test("monthly metrics exclude transfers and keep pending separate", () => {
  const ledger = getLedger("2026-08");
  assert.equal(ledger.summary.recordCount, 6);
  assert.equal(ledger.summary.inflowCents, 1241167);
  assert.equal(ledger.summary.outflowCents, 463980);
  assert.equal(ledger.summary.netIncomeCents, 777187);
  assert.equal(ledger.summary.pendingOutflowCents, 417404);
  assert.equal(ledger.latestImport.duplicateRecordCount, 2);
});

test("immutable conflicts stop import instead of rewriting history", () => {
  const changed = structuredClone(sample);
  changed.transactions[0].amountCents += 1;
  changed.summary.uniqueInflowCents += 1;
  const preview = previewImport(changed);
  assert.equal(preview.conflicts.length, 1);
  assert.deepEqual(preview.conflicts[0].fields, ["amount_cents"]);
});
