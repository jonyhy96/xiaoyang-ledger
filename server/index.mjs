import express from "express";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { closeDatabase } from "./db.mjs";
import { formatValidationError } from "./import-schema.mjs";
import {
  addManualTransaction,
  applyImport,
  deleteTransaction,
  exportLedger,
  getLedger,
  previewImport,
} from "./ledger.mjs";

const app = express();
const production =
  process.argv.includes("--production") ||
  process.env.NODE_ENV === "production";
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3010);
const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    service: "xiaoyang-ledger",
    localOnly: host === "127.0.0.1",
  });
});

app.get("/api/ledger", (request, response, next) => {
  try {
    response.json(getLedger(String(request.query.month || "") || undefined));
  } catch (error) {
    next(error);
  }
});

app.post("/api/import/preview", (request, response, next) => {
  try {
    const preview = previewImport(request.body);
    response.json({
      month: preview.ledger.month,
      wouldInsert: preview.wouldInsert,
      wouldUpdate: preview.wouldUpdate,
      unchanged: preview.unchanged,
      conflicts: preview.conflicts,
      duplicateCount: preview.duplicateCount,
      pendingCount: preview.pendingCount,
      excludedCount: preview.excludedCount,
      summary: preview.ledger.summary,
      sources: preview.ledger.sources,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/import/apply", (request, response, next) => {
  try {
    response.json(applyImport(request.body));
  } catch (error) {
    next(error);
  }
});

app.post("/api/transactions", (request, response, next) => {
  try {
    response.status(201).json(addManualTransaction(request.body));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/transactions/:id", (request, response, next) => {
  try {
    response.json(deleteTransaction(request.params.id));
  } catch (error) {
    next(error);
  }
});

app.get("/api/export", (request, response, next) => {
  try {
    const month = String(
      request.query.month || new Date().toISOString().slice(0, 7),
    );
    response.setHeader(
      "Content-Disposition",
      `attachment; filename=xiaoyang-ledger-${month}.json`,
    );
    response.json(exportLedger(month));
  } catch (error) {
    next(error);
  }
});

if (production) {
  const dist = resolve(projectRoot, "dist");
  app.use(express.static(dist, { index: false }));
  app.get("*path", (_request, response) =>
    response.sendFile(resolve(dist, "index.html")),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: projectRoot,
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

app.use((error, _request, response, _next) => {
  void _next;
  const status =
    Number(error?.statusCode) || (error?.name === "ZodError" ? 400 : 400);
  response.status(status).json({
    error: formatValidationError(error),
    details: error?.details,
  });
});

const server = app.listen(port, host, () => {
  console.log(`小羊账本已启动：http://${host}:${port}`);
});

function shutdown() {
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
