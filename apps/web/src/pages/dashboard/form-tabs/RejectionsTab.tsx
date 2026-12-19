import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Badge } from "../../../components/ui/primitives";
import { formatRelativeTime } from "../../../lib/config";
import { apiRequest } from "../../../lib/rpc";
import type { FormRecord, RejectionRecord } from "../../../lib/types";

export function RejectionsTab({ form }: { form: FormRecord }) {
  const query = useQuery({
    queryKey: ["rejections", form.id],
    queryFn: () =>
      apiRequest<{ rejections: RejectionRecord[] }>(
        `/api/analytics/forms/${form.id}/rejections`
      ),
  });

  const rejections = query.data?.rejections ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-zinc-950">Rejection Debugger</h3>
        <p className="text-xs text-zinc-500">
          Inspect blocked origins, rate-limit hits, invalid CAPTCHAs, and schema validation errors
          (retained 14 days, no sensitive payloads stored).
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {rejections.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <AlertTriangle className="h-6 w-6 text-muted-foreground/50" />
            <p className="text-sm font-bold text-foreground">No rejected requests logged</p>
            <p className="text-xs text-muted-foreground">
              Any 400, 401, 403, 422, or 429 ingestion response appears here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Reason Code</th>
                  <th className="px-4 py-2.5 font-medium">Origin / IP</th>
                  <th className="px-4 py-2.5 font-medium">Field Errors</th>
                  <th className="px-4 py-2.5 font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-[13px]">
                {rejections.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">
                      <Badge tone={r.httpStatus >= 429 ? "warning" : "danger"}>
                        {r.httpStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-900">
                      {r.reasonCode}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">
                      <div>{r.origin ?? "—"}</div>
                      <div>{r.ipMasked ?? "—"}</div>
                    </td>
                    <td className="px-4 py-3">
                      {r.fieldErrors ? (
                        <code className="block max-w-xs truncate rounded bg-zinc-100 px-2 py-1 font-mono text-[11px] text-zinc-700">
                          {JSON.stringify(r.fieldErrors)}
                        </code>
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                      {formatRelativeTime(r.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
