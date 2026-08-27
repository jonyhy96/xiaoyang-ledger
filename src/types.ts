export type TransactionType =
  | "income"
  | "expense"
  | "refund"
  | "transfer"
  | "debt_payment"
  | "debt_principal"
  | "debt_interest";

export type LedgerTransaction = {
  id: string;
  externalId: string | null;
  occurredAt: string;
  type: TransactionType;
  direction: "in" | "out";
  category: string;
  amountCents: number;
  source: string;
  note: string;
  dataQuality: "confirmed" | "estimated";
  importBatchId: string | null;
};

export type ImportBatch = {
  id: string;
  month: string;
  collectedThrough: string;
  sources: string[];
  sourceRecordCount: number;
  uniqueRecordCount: number;
  importedRecordCount: number;
  inflowCents: number;
  outflowCents: number;
  duplicateCents: number;
  pendingOutflowCents: number;
  duplicateRecordCount: number;
  pendingRecordCount: number;
  excludedRecordCount: number;
  createdAt: string;
  details: {
    duplicates: unknown[];
    pending: unknown[];
    excluded: unknown[];
  };
};

export type LedgerData = {
  month: string;
  availableMonths: string[];
  summary: {
    recordCount: number;
    inflowCents: number;
    outflowCents: number;
    refundCents: number;
    debtPaymentCents: number;
    transferInCents: number;
    transferOutCents: number;
    netIncomeCents: number;
    pendingOutflowCents: number;
  };
  transactions: LedgerTransaction[];
  sourceSummary: Array<{
    source: string;
    count: number;
    inflowCents: number;
    outflowCents: number;
  }>;
  imports: ImportBatch[];
  latestImport: ImportBatch | null;
};

export type ImportPreview = {
  month: string;
  wouldInsert: number;
  wouldUpdate: number;
  unchanged: number;
  conflicts: Array<{ externalId: string; fields: string[] }>;
  duplicateCount: number;
  pendingCount: number;
  excludedCount: number;
  sources: string[];
  summary: {
    sourceRecordCount: number;
    uniqueRecordCount: number;
    uniqueInflowCents: number;
    uniqueOutflowCents: number;
    duplicateCents: number;
    pendingOutflowCents: number;
  };
};
