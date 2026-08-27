PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL,
  external_id TEXT,
  occurred_at TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'refund', 'transfer', 'debt_payment', 'debt_principal', 'debt_interest')),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  category TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  source TEXT NOT NULL DEFAULT 'manual',
  note TEXT NOT NULL DEFAULT '',
  data_quality TEXT NOT NULL DEFAULT 'confirmed' CHECK (data_quality IN ('confirmed', 'estimated')),
  import_batch_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS transactions_external_id_idx
  ON transactions (external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS transactions_month_idx
  ON transactions (substr(occurred_at, 1, 7), occurred_at DESC);

CREATE INDEX IF NOT EXISTS transactions_source_idx
  ON transactions (source);

CREATE TABLE IF NOT EXISTS import_batches (
  id TEXT PRIMARY KEY NOT NULL,
  month TEXT NOT NULL,
  collected_through TEXT NOT NULL,
  sources_json TEXT NOT NULL DEFAULT '[]',
  source_record_count INTEGER NOT NULL DEFAULT 0,
  unique_record_count INTEGER NOT NULL DEFAULT 0,
  imported_record_count INTEGER NOT NULL DEFAULT 0,
  inflow_cents INTEGER NOT NULL DEFAULT 0,
  outflow_cents INTEGER NOT NULL DEFAULT 0,
  duplicate_cents INTEGER NOT NULL DEFAULT 0,
  pending_outflow_cents INTEGER NOT NULL DEFAULT 0,
  duplicate_record_count INTEGER NOT NULL DEFAULT 0,
  pending_record_count INTEGER NOT NULL DEFAULT 0,
  excluded_record_count INTEGER NOT NULL DEFAULT 0,
  details_json TEXT NOT NULL DEFAULT '{"duplicates":[],"pending":[],"excluded":[]}',
  file_digest TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS import_batches_month_idx
  ON import_batches (month, created_at DESC);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_version', '1');
