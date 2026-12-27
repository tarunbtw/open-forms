import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Archive,
  CheckCheck,
  Download,
  Eye,
  FileText,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatBytes } from "@open-forms/shared";
import { Badge, Button, Input } from "../../../components/ui/primitives";
import { API_BASE_URL, formatRelativeTime } from "../../../lib/config";
import { apiRequest } from "../../../lib/rpc";
import type {
  FormRecord,
  SchemaVersionRecord,
  SubmissionRecord,
} from "../../../lib/types";

type StatusTab = "inbox" | "unread" | "archived" | "spam";

interface SubmissionsResponse {
  items: SubmissionRecord[];
  page: number;
  limit: number;
  total: number;
}

const columnHelper = createColumnHelper<SubmissionRecord>();

export function SubmissionsTab({
  form,
  activeSchema,
}: {
  form: FormRecord;
  activeSchema: SchemaVersionRecord | null;
}) {
  const queryClient = useQueryClient();
  const [statusTab, setStatusTab] = useState<StatusTab>("inbox");
  const [search, setSearch] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [decryptSensitive, setDecryptSensitive] = useState(false);

  const queryParams = new URLSearchParams({
    status: statusTab,
    page: String(page),
    limit: "25",
  });
  if (search.trim()) queryParams.set("q", search.trim());
  if (filterKey.trim() && filterValue.trim()) {
    queryParams.set("fieldKey", filterKey.trim());
    queryParams.set("fieldValue", filterValue.trim());
  }

  const listQuery = useQuery({
    queryKey: ["submissions", form.id, statusTab, search, filterKey, filterValue, page],
    queryFn: () =>
      apiRequest<SubmissionsResponse>(
        `/api/forms/${form.id}/submissions?${queryParams.toString()}`
      ),
  });

  const detailQuery = useQuery({
    queryKey: ["submission-detail", form.id, activeSubId, decryptSensitive],
    queryFn: () =>
      apiRequest<{ submission: SubmissionRecord }>(
        `/api/forms/${form.id}/submissions/${activeSubId}${decryptSensitive ? "?decrypt=true" : ""}`
      ),
    enabled: activeSubId !== null,
  });

  const bulkMutation = useMutation({
    mutationFn: (payload: {
      ids: string[];
      action: "read" | "unread" | "archived" | "restore_spam" | "delete";
    }) =>
      apiRequest<{ affected: number }>(`/api/forms/${form.id}/submissions/bulk`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, vars) => {
      setSelectedIds(new Set());
      if (vars.action === "delete" && activeSubId && vars.ids.includes(activeSubId)) {
        setActiveSubId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ["submissions", form.id] });
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
      toast.success("Submissions updated");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    },
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));

  const dynamicFieldKeys = useMemo(() => {
    const schemaKeys = (activeSchema?.fields ?? [])
      .filter((f) => f.type !== "file" && !f.sensitive)
      .slice(0, 3)
      .map((f) => f.key);
    if (schemaKeys.length > 0) return schemaKeys;
    const discovered = new Set<string>();
    for (const row of items) {
      for (const k of Object.keys(row.payload)) {
        if (discovered.size < 3) discovered.add(k);
      }
    }
    return Array.from(discovered);
  }, [activeSchema, items]);

  const columns = useMemo(() => {
    const toggleAll = () => {
      if (selectedIds.size === items.length && items.length > 0) {
        setSelectedIds(new Set());
      } else {
        setSelectedIds(new Set(items.map((r) => r.id)));
      }
    };
    const toggleOne = (id: string) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    };

    return [
      columnHelper.display({
        id: "select",
        header: () => (
          <input
            type="checkbox"
            checked={items.length > 0 && selectedIds.size === items.length}
            onChange={toggleAll}
            className="rounded border-zinc-300"
          />
        ),
        cell: (info) => (
          <input
            type="checkbox"
            checked={selectedIds.has(info.row.original.id)}
            onChange={() => toggleOne(info.row.original.id)}
            onClick={(e) => e.stopPropagation()}
            className="rounded border-zinc-300"
          />
        ),
      }),
      columnHelper.accessor("status", {
        header: "Status",
        cell: (info) => {
          const val = info.getValue();
          return (
            <Badge
              tone={
                val === "unread"
                  ? "info"
                  : val === "spam"
                    ? "danger"
                    : val === "archived"
                      ? "warning"
                      : "neutral"
              }
            >
              {val}
            </Badge>
          );
        },
      }),
      ...dynamicFieldKeys.map((key) =>
        columnHelper.display({
          id: `field-${key}`,
          header: key,
          cell: (info) => {
            const raw = info.row.original.payload[key];
            if (raw === undefined || raw === null) {
              return <span className="text-zinc-300">—</span>;
            }
            const text = typeof raw === "string" ? raw : JSON.stringify(raw);
            return (
              <span className="block max-w-[220px] truncate text-zinc-900">
                {text}
              </span>
            );
          },
        })
      ),
      columnHelper.display({
        id: "indicators",
        header: "Meta",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              {row.encryptedFieldKeys.length > 0 && (
                <span title="Contains AES-256-GCM encrypted fields">
                  <Lock className="h-3.5 w-3.5 text-zinc-500" />
                </span>
              )}
              {row.files.length > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <FileText className="h-3.5 w-3.5" />
                  {row.files.length}
                </span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor("createdAt", {
        header: "Received",
        cell: (info) => (
          <span className="whitespace-nowrap text-xs text-zinc-500">
            {formatRelativeTime(info.getValue())}
          </span>
        ),
      }),
    ];
  }, [dynamicFieldKeys, items, selectedIds]);

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const exportUrl = (format: "csv" | "json") =>
    `${API_BASE_URL}/api/forms/${form.id}/submissions/export?format=${format}&status=${statusTab}`;

  const tabs: Array<{ id: StatusTab; label: string }> = [
    { id: "inbox", label: "Inbox" },
    { id: "unread", label: "Unread" },
    { id: "archived", label: "Archived" },
    { id: "spam", label: "Spam Quarantine" },
  ];

  const activeSub = detailQuery.data?.submission ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-[26px] border border-border bg-card p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusTab(tab.id);
                setPage(1);
                setSelectedIds(new Set());
              }}
              className={`rounded-[22px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusTab === tab.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <a href={exportUrl("csv")} target="_blank" rel="noreferrer">
            <Button variant="secondary" size="sm">
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
          </a>
          <a href={exportUrl("json")} target="_blank" rel="noreferrer">
            <Button variant="secondary" size="sm">
              <Download className="h-3.5 w-3.5" />
              JSON
            </Button>
          </a>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
          <Input
            placeholder="Search submissions..."
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Input
          placeholder="JSON field key"
          className="sm:w-40"
          value={filterKey}
          onChange={(e) => {
            setFilterKey(e.target.value);
            setPage(1);
          }}
        />
        <Input
          placeholder="Exact value"
          className="sm:w-44"
          value={filterValue}
          onChange={(e) => {
            setFilterValue(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-900 bg-zinc-950 px-4 py-2 text-xs text-white">
          <span className="font-medium">{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {statusTab === "spam" ? (
              <button
                type="button"
                onClick={() =>
                  bulkMutation.mutate({
                    ids: Array.from(selectedIds),
                    action: "restore_spam",
                  })
                }
                className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 hover:bg-white/25"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Not Spam
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    bulkMutation.mutate({
                      ids: Array.from(selectedIds),
                      action: "read",
                    })
                  }
                  className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 hover:bg-white/25"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark read
                </button>
                <button
                  type="button"
                  onClick={() =>
                    bulkMutation.mutate({
                      ids: Array.from(selectedIds),
                      action: "archived",
                    })
                  }
                  className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 hover:bg-white/25"
                >
                  <Archive className="h-3.5 w-3.5" /> Archive
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() =>
                bulkMutation.mutate({
                  ids: Array.from(selectedIds),
                  action: "delete",
                })
              }
              className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 hover:bg-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {items.length === 0 ? (
          <div className="px-5 py-14 text-center text-sm text-muted-foreground">
            No submissions in <span className="font-semibold capitalize text-foreground">{statusTab}</span>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-4 py-2.5 font-medium">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-border text-[13px]">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => {
                      setDecryptSensitive(false);
                      setActiveSubId(row.original.id);
                    }}
                    className="cursor-pointer transition-colors hover:bg-muted/50"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {total > 25 && (
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
            <span className="tabular-nums">
              Page {page} of {totalPages} ({total} total)
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {activeSubId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-foreground">Submission Detail</h3>
                <p className="font-mono text-[11px] text-muted-foreground">{activeSubId}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubId(null)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {activeSub ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={activeSub.status === "spam" ? "danger" : "info"}>
                      {activeSub.status}
                    </Badge>
                    <Badge tone="neutral">Spam score: {activeSub.spamScore}</Badge>
                    {activeSub.country && (
                      <Badge tone="neutral">{activeSub.country}</Badge>
                    )}
                  </div>

                  {activeSub.spamReasons.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="font-medium">Spam signals detected</p>
                      <p className="mt-1 font-mono text-[11px]">
                        {activeSub.spamReasons.join(", ")}
                      </p>
                    </div>
                  )}

                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Payload Fields
                    </h4>
                    <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                      {Object.entries(activeSub.payload).map(([k, v]) => (
                        <div key={k} className="px-3.5 py-2.5">
                          <p className="font-mono text-[11px] text-zinc-500">{k}</p>
                          <p className="mt-0.5 break-words text-sm text-zinc-950">
                            {typeof v === "string" ? v : JSON.stringify(v, null, 2)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {activeSub.encryptedFieldKeys.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          <Lock className="h-3 w-3" /> Encrypted Fields (AES-256-GCM)
                        </h4>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setDecryptSensitive((d) => !d)}
                        >
                          {decryptSensitive ? (
                            <>
                              <Lock className="h-3 w-3" /> Hide
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3 w-3" /> Decrypt
                            </>
                          )}
                        </Button>
                      </div>
                      <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-zinc-50">
                        {activeSub.encryptedFieldKeys.map((key) => (
                          <div key={key} className="px-3.5 py-2.5">
                            <p className="font-mono text-[11px] text-zinc-500">{key}</p>
                            <p className="mt-0.5 font-mono text-xs text-zinc-900">
                              {decryptSensitive && activeSub.decryptedFields
                                ? activeSub.decryptedFields[key] ?? ""
                                : "••••••••••••••••••••"}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeSub.files.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Attachments (Private R2)
                      </h4>
                      <div className="space-y-2">
                        {activeSub.files.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between rounded-lg border border-zinc-200 p-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-zinc-950">
                                {file.originalName}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                {file.mimeType} · {formatBytes(file.sizeBytes)}
                              </p>
                            </div>
                            {file.downloadUrl && (
                              <a href={file.downloadUrl} target="_blank" rel="noreferrer">
                                <Button variant="secondary" size="sm">
                                  <Eye className="h-3.5 w-3.5" />
                                  Download
                                </Button>
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Request Metadata
                    </h4>
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] text-zinc-600 space-y-1">
                      <div>Origin: {activeSub.origin ?? "—"}</div>
                      <div>IP: {activeSub.submitterIp ?? "—"}</div>
                      <div>Received: {new Date(activeSub.createdAt).toLocaleString()}</div>
                      <div className="break-all">UA: {activeSub.userAgent ?? "—"}</div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-xs text-zinc-400">Loading...</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
