import Database from "better-sqlite3";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(serverDir, "..");
const configuredDataDir = process.env.XIAOYANG_DATA_DIR || ".private";
export const dataDir = isAbsolute(configuredDataDir)
  ? configuredDataDir
  : resolve(projectRoot, configuredDataDir);
export const backupDir = join(dataDir, "backups");
export const databasePath = join(dataDir, "xiaoyang-ledger.sqlite");

mkdirSync(dataDir, { recursive: true });
mkdirSync(backupDir, { recursive: true });

export const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");
db.exec(readFileSync(join(serverDir, "schema.sql"), "utf8"));

export function backupDatabase() {
  db.pragma("wal_checkpoint(TRUNCATE)");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = join(backupDir, `ledger-pre-import-${stamp}.sqlite`);
  copyFileSync(databasePath, path);
  return basename(path);
}

export function closeDatabase() {
  if (db.open) db.close();
}
