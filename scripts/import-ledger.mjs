import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { closeDatabase } from "../server/db.mjs";
import { applyImport, previewImport } from "../server/ledger.mjs";

function valueAfter(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const input = valueAfter("--input");
const apply = process.argv.includes("--apply");
const dryRun = process.argv.includes("--dry-run");
if (!input || (!apply && !dryRun) || (apply && dryRun)) {
  console.error(
    "用法：node scripts/import-ledger.mjs --input <账单.json> --dry-run|--apply",
  );
  process.exit(2);
}

try {
  const path = resolve(input);
  const ledger = JSON.parse(readFileSync(path, "utf8"));
  if (dryRun) {
    const preview = previewImport(ledger);
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          month: preview.ledger.month,
          wouldInsert: preview.wouldInsert,
          wouldUpdate: preview.wouldUpdate,
          unchanged: preview.unchanged,
          conflicts: preview.conflicts,
          duplicateCount: preview.duplicateCount,
          pendingCount: preview.pendingCount,
          excludedCount: preview.excludedCount,
        },
        null,
        2,
      ),
    );
    if (preview.conflicts.length > 0) process.exitCode = 3;
  } else {
    console.log(
      JSON.stringify({ mode: "apply", ...applyImport(ledger) }, null, 2),
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  if (error?.details) console.error(JSON.stringify(error.details, null, 2));
  process.exitCode = Number(error?.statusCode) === 409 ? 3 : 1;
} finally {
  closeDatabase();
}
