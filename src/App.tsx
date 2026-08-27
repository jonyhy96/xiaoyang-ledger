import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowsDownUp,
  Bank,
  CalendarBlank,
  CheckCircle,
  Clock,
  Database,
  DeviceMobile,
  DownloadSimple,
  ListMagnifyingGlass,
  MagnifyingGlass,
  PiggyBank,
  Plus,
  Receipt,
  ShieldCheck,
  Storefront,
  Trash,
  TrendDown,
  TrendUp,
  UploadSimple,
  WarningCircle,
  X,
  type Icon,
} from "@phosphor-icons/react";
import {
  siAlipay,
  siMeituan,
  siTiktok,
  siWechat,
  type SimpleIcon,
} from "simple-icons";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import type {
  ImportPreview,
  LedgerData,
  LedgerTransaction,
  TransactionType,
} from "./types";

type SourceMeta = {
  label: string;
  logo?: SimpleIcon;
  image?: string;
  background?: string;
  foreground?: string;
  fallbackIcon?: Icon;
};

const sourceMeta: Record<string, SourceMeta> = {
  wechat: {
    label: "微信",
    logo: siWechat,
    background: `#${siWechat.hex}`,
    foreground: "#ffffff",
  },
  alipay: {
    label: "支付宝",
    logo: siAlipay,
    background: `#${siAlipay.hex}`,
    foreground: "#ffffff",
  },
  ccb: {
    label: "建设银行",
    image: "/source-logos/ccb.png",
    fallbackIcon: Bank,
  },
  cmb: {
    label: "招商银行",
    image: "/source-logos/cmb.png",
    fallbackIcon: Bank,
  },
  douyin: {
    label: "抖音",
    logo: siTiktok,
    background: "#161823",
    foreground: "#ffffff",
  },
  xianyu: {
    label: "闲鱼",
    image: "/source-logos/xianyu.png",
    fallbackIcon: Storefront,
  },
  meituan_waimai: {
    label: "美团外卖",
    logo: siMeituan,
    background: `#${siMeituan.hex}`,
    foreground: "#151515",
  },
  manual: { label: "手动记录", fallbackIcon: Receipt },
};

const typeLabels: Record<TransactionType, string> = {
  income: "收入",
  expense: "消费",
  refund: "退款",
  transfer: "转账",
  debt_payment: "贷款还款",
  debt_principal: "偿还本金",
  debt_interest: "支付利息",
};

const defaultMonth = new Date().toISOString().slice(0, 7);

function formatMoney(cents: number, sign = false) {
  const value = cents / 100;
  const prefix = sign && value > 0 ? "+" : "";
  return `${prefix}${new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(value)}`;
}

function formatDate(value: string) {
  const [date, time] = value.split(" ");
  const parts = date.split("-");
  return `${parts[1]}月${parts[2]}日${time ? ` ${time}` : ""}`;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "请求失败");
  return payload;
}

function SourceMark({
  source,
  small = false,
}: {
  source: string;
  small?: boolean;
}) {
  const meta = sourceMeta[source] || {
    label: source,
    fallbackIcon: Database,
  };
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(meta.image && !imageFailed);
  const SourceIcon = meta.fallbackIcon || Database;
  return (
    <span
      className={`source-mark source-${source} ${small ? "small" : ""}`}
      title={meta.label}
    >
      <span
        className={`source-logo ${showImage ? "source-logo-image" : ""}`}
        style={
          meta.logo
            ? {
                backgroundColor: meta.background,
                color: meta.foreground,
              }
            : undefined
        }
        aria-hidden="true"
      >
        {showImage ? (
          <img src={meta.image} alt="" onError={() => setImageFailed(true)} />
        ) : meta.logo ? (
          <svg viewBox="0 0 24 24" role="presentation">
            <path d={meta.logo.path} fill="currentColor" />
          </svg>
        ) : (
          <SourceIcon
            size={small ? 14 : 18}
            weight="duotone"
            aria-hidden="true"
          />
        )}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}

function Metric({
  label,
  value,
  detail,
  tone,
  icon: MetricIcon,
}: {
  label: string;
  value: string;
  detail: string;
  tone: string;
  icon: Icon;
}) {
  return (
    <article className={`metric metric-${tone}`}>
      <header>
        <span>{label}</span>
        <MetricIcon size={19} weight="duotone" />
      </header>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function LoadingState() {
  return (
    <main className="app-shell" aria-busy="true">
      <div className="skeleton skeleton-header" />
      <div className="skeleton-grid">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="skeleton skeleton-metric" key={index} />
        ))}
      </div>
      <div className="skeleton skeleton-table" />
    </main>
  );
}

function EmptyLedger({
  onImport,
  onManual,
}: {
  onImport: () => void;
  onManual: () => void;
}) {
  return (
    <section className="empty-ledger">
      <div className="empty-copy">
        <span className="section-label">本地账本已就绪</span>
        <h2>先导入一个月，账本才开始说真话</h2>
        <p>
          使用 Mobile MCP 采集后导入规范
          JSON，或先手动记一笔。所有数据只写入这台电脑。
        </p>
        <div className="action-row">
          <button className="primary-button" type="button" onClick={onImport}>
            <UploadSimple size={18} />
            导入账单
          </button>
          <button className="secondary-button" type="button" onClick={onManual}>
            <Plus size={18} />
            手动记一笔
          </button>
        </div>
      </div>
      <img src="/xiaoyang-mascot.png" alt="抱着账本的小羊吉祥物" />
    </section>
  );
}

const columnHelper = createColumnHelper<LedgerTransaction>();

function TransactionsTable({
  rows,
  onDelete,
}: {
  rows: LedgerTransaction[];
  onDelete: (row: LedgerTransaction) => void;
}) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "occurredAt", desc: true },
  ]);
  const columns = useMemo(
    () => [
      columnHelper.accessor("occurredAt", {
        header: "时间",
        cell: ({ getValue }) => <time>{formatDate(getValue())}</time>,
      }),
      columnHelper.accessor("source", {
        header: "来源",
        cell: ({ getValue }) => <SourceMark source={getValue()} small />,
        enableSorting: false,
      }),
      columnHelper.accessor("category", {
        header: "消费内容",
        cell: ({ row, getValue }) => (
          <div className="transaction-copy">
            <strong>{getValue()}</strong>
            <span>{row.original.note || typeLabels[row.original.type]}</span>
          </div>
        ),
        enableSorting: false,
      }),
      columnHelper.accessor("type", {
        header: "类型",
        cell: ({ getValue }) => (
          <span className={`type-tag type-${getValue()}`}>
            {typeLabels[getValue()]}
          </span>
        ),
        enableSorting: false,
      }),
      columnHelper.accessor("amountCents", {
        header: "金额",
        cell: ({ row, getValue }) => (
          <strong className={`amount amount-${row.original.direction}`}>
            {row.original.direction === "in" ? "+" : "-"}
            {formatMoney(getValue())}
          </strong>
        ),
      }),
      columnHelper.display({
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <button
            className="icon-button"
            type="button"
            aria-label={`删除 ${row.original.category}`}
            onClick={() => onDelete(row.original)}
          >
            <Trash size={16} />
          </button>
        ),
      }),
    ],
    [onDelete],
  );
  // TanStack Table owns an imperative table instance; React Compiler intentionally skips it.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="table-scroll">
      <table>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id}>
                  {header.isPlaceholder ? null : (
                    <button
                      className={
                        header.column.getCanSort()
                          ? "sort-button"
                          : "plain-header"
                      }
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      disabled={!header.column.getCanSort()}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                      {header.column.getCanSort() && (
                        <ArrowsDownUp size={13} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ImportDialog({
  onClose,
  onApplied,
}: {
  onClose: () => void;
  onApplied: (month: string) => void;
}) {
  const [text, setText] = useState("");
  const [payload, setPayload] = useState<unknown>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const loadText = (value: string) => {
    setText(value);
    setPreview(null);
    setError("");
    try {
      setPayload(JSON.parse(value));
    } catch {
      setPayload(null);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("文件超过 2MB 限制");
      return;
    }
    loadText(await file.text());
  };

  const runPreview = async () => {
    if (!payload) {
      setError("请先选择有效的 JSON 文件");
      return;
    }
    setWorking(true);
    try {
      const result = await requestJson<ImportPreview>("/api/import/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      setPreview(result);
      setError("");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "预览失败");
    } finally {
      setWorking(false);
    }
  };

  const apply = async () => {
    if (!payload || !preview || preview.conflicts.length > 0) return;
    setWorking(true);
    try {
      const result = await requestJson<{ month: string }>("/api/import/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      onApplied(result.month);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "导入失败");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="dialog import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
      >
        <header>
          <div>
            <span className="section-label">Mobile MCP 交接点</span>
            <h2 id="import-title">核对后再写入</h2>
            <p>先预览新增、更新、重复与待扣，再执行正式导入。</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="关闭"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <label className="file-drop">
          <UploadSimple size={28} weight="duotone" />
          <strong>选择账单 JSON</strong>
          <span>最大 2MB，不接收截图或凭据</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
        </label>
        <details>
          <summary>查看 JSON 内容</summary>
          <textarea
            value={text}
            onChange={(event) => loadText(event.target.value)}
            placeholder="也可以在这里粘贴规范 JSON"
            rows={8}
          />
        </details>
        {preview && (
          <div className="preview-grid">
            <article>
              <span>准备新增</span>
              <strong>{preview.wouldInsert}</strong>
            </article>
            <article>
              <span>内容更新</span>
              <strong>{preview.wouldUpdate}</strong>
            </article>
            <article>
              <span>保持不变</span>
              <strong>{preview.unchanged}</strong>
            </article>
            <article>
              <span>银行镜像</span>
              <strong>{preview.duplicateCount}</strong>
            </article>
            <article>
              <span>待扣项目</span>
              <strong>{preview.pendingCount}</strong>
            </article>
            <article
              className={preview.conflicts.length > 0 ? "danger" : "safe"}
            >
              <span>冲突</span>
              <strong>{preview.conflicts.length}</strong>
            </article>
          </div>
        )}
        {error && (
          <p className="form-message error">
            <WarningCircle size={17} />
            {error}
          </p>
        )}
        <footer>
          <button
            className="secondary-button"
            type="button"
            onClick={runPreview}
            disabled={working || !payload}
          >
            {working ? "检查中..." : "预览导入"}
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={apply}
            disabled={working || !preview || preview.conflicts.length > 0}
          >
            <ShieldCheck size={18} />
            确认写入
          </button>
        </footer>
      </section>
    </div>
  );
}

function ManualDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (month: string) => void;
}) {
  const [type, setType] = useState<TransactionType>("expense");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const direction = type === "income" || type === "refund" ? "in" : "out";
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const occurredAt = String(form.get("occurredAt"));
    setWorking(true);
    try {
      await requestJson("/api/transactions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type,
          direction:
            type === "transfer" ? String(form.get("direction")) : direction,
          category: String(form.get("category")),
          amountCents: Math.round(Number(form.get("amount")) * 100),
          occurredAt,
          note: String(form.get("note") || ""),
        }),
      });
      onSaved(occurredAt.slice(0, 7));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "保存失败");
    } finally {
      setWorking(false);
    }
  };
  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-title"
      >
        <header>
          <div>
            <span className="section-label">补充遗漏</span>
            <h2 id="manual-title">手动记一笔</h2>
            <p>只填写资金事实，不需要维护复杂账户体系。</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="关闭"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <form onSubmit={submit} className="manual-form">
          <label>
            <span>流水类型</span>
            <select
              value={type}
              onChange={(event) =>
                setType(event.target.value as TransactionType)
              }
            >
              <option value="expense">消费</option>
              <option value="income">收入</option>
              <option value="refund">退款</option>
              <option value="debt_payment">贷款还款</option>
              <option value="debt_principal">偿还本金</option>
              <option value="debt_interest">支付利息</option>
              <option value="transfer">账户转账</option>
            </select>
          </label>
          {type === "transfer" && (
            <label>
              <span>转账方向</span>
              <select name="direction">
                <option value="out">转出</option>
                <option value="in">转入</option>
              </select>
            </label>
          )}
          <label>
            <span>分类</span>
            <input
              name="category"
              required
              maxLength={80}
              placeholder="餐饮、工资、房贷等"
            />
          </label>
          <label>
            <span>金额（元）</span>
            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              required
            />
          </label>
          <label>
            <span>发生日期</span>
            <input
              name="occurredAt"
              type="date"
              defaultValue={new Date().toISOString().slice(0, 10)}
              required
            />
          </label>
          <label className="span-full">
            <span>消费内容或说明</span>
            <input name="note" maxLength={500} placeholder="可选" />
          </label>
          {error && (
            <p className="form-message error span-full">
              <WarningCircle size={17} />
              {error}
            </p>
          )}
          <footer className="span-full">
            <button
              className="secondary-button"
              type="button"
              onClick={onClose}
            >
              取消
            </button>
            <button className="primary-button" type="submit" disabled={working}>
              {working ? "保存中..." : "保存流水"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function App() {
  const [month, setMonth] = useState(defaultMonth);
  const [data, setData] = useState<LedgerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  const [flow, setFlow] = useState("all");
  const [dialog, setDialog] = useState<"import" | "manual" | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (targetMonth: string) => {
    setLoading(true);
    try {
      const result = await requestJson<LedgerData>(
        `/api/ledger?month=${encodeURIComponent(targetMonth)}`,
      );
      setData(result);
      setError("");
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "账本读取失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Loading remote state is the external synchronization performed by this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(month);
  }, [load, month]);

  const rows = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    return data.transactions.filter((row) => {
      if (source !== "all" && row.source !== source) return false;
      if (flow !== "all" && row.direction !== flow) return false;
      if (!query) return true;
      return `${row.category} ${row.note} ${sourceMeta[row.source]?.label || row.source} ${typeLabels[row.type]}`
        .toLowerCase()
        .includes(query);
    });
  }, [data, flow, search, source]);

  const categories = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of data?.transactions || []) {
      if (row.type !== "expense") continue;
      totals.set(
        row.category,
        (totals.get(row.category) || 0) + row.amountCents,
      );
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [data]);

  const deleteRow = useCallback(
    async (row: LedgerTransaction) => {
      if (!window.confirm(`确认删除“${row.category}”这条流水？`)) return;
      try {
        await requestJson(`/api/transactions/${encodeURIComponent(row.id)}`, {
          method: "DELETE",
        });
        setNotice("流水已删除");
        await load(month);
      } catch (nextError) {
        setNotice(nextError instanceof Error ? nextError.message : "删除失败");
      }
    },
    [load, month],
  );

  if (loading && !data) return <LoadingState />;

  if (!data)
    return (
      <div className="app-shell">
        <header className="topbar">
          <a className="brand" href="/">
            <img src="/xiaoyang-mascot.png" alt="" />
            <span>
              <strong>小羊账本</strong>
              <small>本地 AI 自动记账</small>
            </span>
          </a>
        </header>
        <main>
          <section className="empty-ledger">
            <div className="empty-copy">
              <span className="section-label">读取失败</span>
              <h2>账本暂时没有打开</h2>
              <p>{error || "请确认本地服务与数据库目录可用。"}</p>
              <div className="action-row">
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => void load(month)}
                >
                  重新加载
                </button>
              </div>
            </div>
            <img src="/xiaoyang-mascot.png" alt="抱着账本的小羊吉祥物" />
          </section>
        </main>
      </div>
    );

  const summary = data?.summary;
  const netPositive = (summary?.netIncomeCents || 0) >= 0;
  const latest = data?.latestImport;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="小羊账本首页">
          <img src="/xiaoyang-mascot.png" alt="" />
          <span>
            <strong>小羊账本</strong>
            <small>本地 AI 自动记账</small>
          </span>
        </a>
        <nav aria-label="账本操作">
          <a className="text-action" href={`/api/export?month=${month}`}>
            <DownloadSimple size={17} />
            导出本月
          </a>
          <button
            className="secondary-button compact"
            type="button"
            onClick={() => setDialog("manual")}
          >
            <Plus size={17} />
            手动记一笔
          </button>
          <button
            className="primary-button compact"
            type="button"
            onClick={() => setDialog("import")}
          >
            <UploadSimple size={17} />
            导入账单
          </button>
        </nav>
      </header>

      <main>
        <section className="ledger-intro">
          <div>
            <span className="section-label">
              <ShieldCheck size={15} />
              数据只保存在本机
            </span>
            <h1>
              {month.slice(0, 4)} 年 {Number(month.slice(5))} 月账本
            </h1>
            <p>
              {latest
                ? `采集至 ${latest.collectedThrough}，${latest.sources.length} 个来源已核对。`
                : "还没有 Mobile MCP 导入记录。"}
            </p>
          </div>
          <label className="month-picker">
            <CalendarBlank size={18} />
            <span className="sr-only">选择月份</span>
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
        </section>

        {error && (
          <p className="page-error">
            <WarningCircle size={18} />
            {error}
            <button type="button" onClick={() => void load(month)}>
              重新加载
            </button>
          </p>
        )}
        {notice && (
          <p className="page-notice">
            <CheckCircle size={18} />
            {notice}
            <button
              className="icon-button"
              type="button"
              aria-label="关闭提示"
              onClick={() => setNotice("")}
            >
              <X size={15} />
            </button>
          </p>
        )}

        {data && data.transactions.length === 0 && !latest ? (
          <EmptyLedger
            onImport={() => setDialog("import")}
            onManual={() => setDialog("manual")}
          />
        ) : (
          <>
            <section className="metrics" aria-label="月度收支摘要">
              <Metric
                label="本月流入"
                value={formatMoney(summary?.inflowCents || 0)}
                detail={`含退款 ${formatMoney(summary?.refundCents || 0)}`}
                tone="in"
                icon={TrendUp}
              />
              <Metric
                label="本月流出"
                value={formatMoney(summary?.outflowCents || 0)}
                detail={`其中还贷 ${formatMoney(summary?.debtPaymentCents || 0)}`}
                tone="out"
                icon={TrendDown}
              />
              <Metric
                label={netPositive ? "本月攒下" : "本月超支"}
                value={formatMoney(summary?.netIncomeCents || 0, true)}
                detail="流入减去消费与还贷"
                tone={netPositive ? "net" : "danger"}
                icon={PiggyBank}
              />
              <Metric
                label="待扣项目"
                value={formatMoney(summary?.pendingOutflowCents || 0)}
                detail="尚未计入实际流出"
                tone="pending"
                icon={Clock}
              />
              <Metric
                label="去重后明细"
                value={`${summary?.recordCount || 0} 笔`}
                detail={`排除转账流入 ${formatMoney(summary?.transferInCents || 0)}`}
                tone="count"
                icon={ListMagnifyingGlass}
              />
            </section>

            <section className="source-strip" aria-labelledby="source-title">
              <header>
                <div>
                  <span className="section-label">来源核对</span>
                  <h2 id="source-title">一次汇总，避免重复记账</h2>
                </div>
                <p>
                  {latest
                    ? `${latest.duplicateRecordCount} 笔银行镜像未重复计入，${latest.pendingRecordCount} 笔待扣单列。`
                    : "手动记录不会制造银行镜像。"}
                </p>
              </header>
              <div>
                {Object.keys(sourceMeta)
                  .filter(
                    (key) =>
                      key !== "manual" ||
                      data.sourceSummary.some(
                        (item) => item.source === "manual",
                      ),
                  )
                  .map((key) => {
                    const stats = data.sourceSummary.find(
                      (item) => item.source === key,
                    );
                    return (
                      <article
                        key={key}
                        className={stats ? "connected" : "not-seen"}
                      >
                        <SourceMark source={key} />
                        <strong>{stats?.count || 0}</strong>
                        <small>{stats ? "本月明细" : "本月未见"}</small>
                      </article>
                    );
                  })}
              </div>
            </section>

            <div className="content-grid">
              <section className="transactions-panel">
                <header className="panel-header">
                  <div>
                    <span className="section-label">交易明细</span>
                    <h2>每一笔都能追溯来源</h2>
                  </div>
                  <span>
                    {rows.length} / {data.transactions.length} 笔
                  </span>
                </header>
                <div className="filters">
                  <label className="search-field">
                    <MagnifyingGlass size={17} />
                    <span className="sr-only">搜索明细</span>
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="搜索分类、商户或消费内容"
                    />
                  </label>
                  <label>
                    <span className="sr-only">按来源筛选</span>
                    <select
                      value={source}
                      onChange={(event) => setSource(event.target.value)}
                    >
                      <option value="all">全部来源</option>
                      {data.sourceSummary.map((item) => (
                        <option key={item.source} value={item.source}>
                          {sourceMeta[item.source]?.label || item.source}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="sr-only">按方向筛选</span>
                    <select
                      value={flow}
                      onChange={(event) => setFlow(event.target.value)}
                    >
                      <option value="all">全部方向</option>
                      <option value="out">仅流出</option>
                      <option value="in">仅流入</option>
                    </select>
                  </label>
                </div>
                {rows.length > 0 ? (
                  <TransactionsTable rows={rows} onDelete={deleteRow} />
                ) : (
                  <div className="table-empty">
                    <MagnifyingGlass size={28} />
                    <strong>没有匹配的明细</strong>
                    <span>调整来源、方向或关键词。</span>
                  </div>
                )}
              </section>

              <aside className="insights-panel">
                <section>
                  <header>
                    <span className="section-label">支出去向</span>
                    <h2>本月消费集中在哪里</h2>
                  </header>
                  {categories.length > 0 ? (
                    <div className="category-list">
                      {categories.map(([category, amount], index) => (
                        <article key={category}>
                          <span>{category}</span>
                          <strong>{formatMoney(amount)}</strong>
                          <i
                            style={{
                              width: `${Math.max(8, (amount / categories[0][1]) * 100)}%`,
                            }}
                          />
                          <small>
                            {index === 0
                              ? "本月最高"
                              : `${Math.round((amount / (summary?.outflowCents || 1)) * 100)}%`}
                          </small>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="aside-empty">本月还没有消费明细。</p>
                  )}
                </section>
                <section className="sync-card">
                  <header>
                    <DeviceMobile size={24} weight="duotone" />
                    <div>
                      <span>Mobile MCP</span>
                      <strong>
                        {latest ? "最近一次导入完成" : "等待首次导入"}
                      </strong>
                    </div>
                  </header>
                  {latest ? (
                    <dl>
                      <div>
                        <dt>采集截止</dt>
                        <dd>{latest.collectedThrough}</dd>
                      </div>
                      <div>
                        <dt>去重金额</dt>
                        <dd>{formatMoney(latest.duplicateCents)}</dd>
                      </div>
                      <div>
                        <dt>本次写入</dt>
                        <dd>{latest.importedRecordCount} 笔</dd>
                      </div>
                    </dl>
                  ) : (
                    <p>
                      安装随项目提供的 Skill 后，可以让 Codex
                      从已连接手机生成账单文件。
                    </p>
                  )}
                  <button
                    className="text-action"
                    type="button"
                    onClick={() => setDialog("import")}
                  >
                    打开导入中心
                  </button>
                </section>
              </aside>
            </div>
          </>
        )}
      </main>

      <footer className="site-footer">
        <span>
          <ShieldCheck size={16} />
          本地优先，不保存密码、完整卡号、余额或原始截图
        </span>
        <a
          href="https://github.com/mobile-next/mobile-mcp"
          target="_blank"
          rel="noreferrer"
        >
          Mobile MCP 项目
        </a>
      </footer>

      {dialog === "import" && (
        <ImportDialog
          onClose={() => setDialog(null)}
          onApplied={(targetMonth) => {
            setDialog(null);
            setMonth(targetMonth);
            setNotice("账单已核对并写入，本地数据库已自动备份");
            void load(targetMonth);
          }}
        />
      )}
      {dialog === "manual" && (
        <ManualDialog
          onClose={() => setDialog(null)}
          onSaved={(targetMonth) => {
            setDialog(null);
            setMonth(targetMonth);
            setNotice("流水已保存");
            void load(targetMonth);
          }}
        />
      )}
    </div>
  );
}
