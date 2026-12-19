import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Trash2, Webhook } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  CopyButton,
  Input,
  Label,
  Modal,
} from "../../../components/ui/primitives";
import { formatRelativeTime } from "../../../lib/config";
import { apiRequest } from "../../../lib/rpc";
import type {
  FormRecord,
  WebhookDeliveryRecord,
  WebhookEndpointRecord,
} from "../../../lib/types";

export function WebhooksTab({ form }: { form: FormRecord }) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [selectedWebhookId, setSelectedWebhookId] = useState<string | null>(null);

  const webhooksQuery = useQuery({
    queryKey: ["webhooks", form.id],
    queryFn: () =>
      apiRequest<{ webhooks: WebhookEndpointRecord[] }>(
        `/api/forms/${form.id}/webhooks`
      ),
  });

  const deliveriesQuery = useQuery({
    queryKey: ["webhook-deliveries", form.id, selectedWebhookId],
    queryFn: () =>
      apiRequest<{ deliveries: WebhookDeliveryRecord[] }>(
        `/api/forms/${form.id}/webhooks/${selectedWebhookId}/deliveries`
      ),
    enabled: selectedWebhookId !== null,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ webhook: WebhookEndpointRecord; signingSecret: string }>(
        `/api/forms/${form.id}/webhooks`,
        {
          method: "POST",
          body: JSON.stringify({ url: url.trim(), isActive: true, events: ["submission.created"] }),
        }
      ),
    onSuccess: (data) => {
      setUrl("");
      setRevealedSecret(data.signingSecret);
      setSelectedWebhookId(data.webhook.id);
      void queryClient.invalidateQueries({ queryKey: ["webhooks", form.id] });
      toast.success("Webhook endpoint added");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to add webhook");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (webhookId: string) =>
      apiRequest(`/api/forms/${form.id}/webhooks/${webhookId}`, {
        method: "DELETE",
      }),
    onSuccess: (_d, webhookId) => {
      if (selectedWebhookId === webhookId) setSelectedWebhookId(null);
      void queryClient.invalidateQueries({ queryKey: ["webhooks", form.id] });
      toast.success("Webhook removed");
    },
  });

  const replayMutation = useMutation({
    mutationFn: (deliveryId: string) =>
      apiRequest(`/api/forms/${form.id}/webhooks/deliveries/${deliveryId}/replay`, {
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["webhook-deliveries", form.id, selectedWebhookId],
      });
      toast.success("Delivery replayed");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Replay failed");
    },
  });

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const webhooks = webhooksQuery.data?.webhooks ?? [];
  const deliveries = deliveriesQuery.data?.deliveries ?? [];

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <Label>HTTPS Webhook Endpoint URL</Label>
          <Input
            required
            type="url"
            placeholder="https://api.acme.dev/webhooks/formsy"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={createMutation.isPending}>
          <Plus className="h-3.5 w-3.5" />
          Add Endpoint
        </Button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {webhooks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <Webhook className="h-6 w-6 text-muted-foreground/50" />
            <p className="text-sm font-bold text-foreground">No webhooks configured</p>
            <p className="text-xs text-muted-foreground">
              Add an HTTPS endpoint above. Private IPs and metadata hosts are blocked (SSRF
              protection).
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {webhooks.map((wh) => (
              <div
                key={wh.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs text-zinc-950">{wh.url}</span>
                    <Badge tone={wh.isActive ? "success" : "neutral"}>
                      {wh.isActive ? "active" : "paused"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Events: {wh.events.join(", ")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setSelectedWebhookId((curr) => (curr === wh.id ? null : wh.id))
                    }
                  >
                    {selectedWebhookId === wh.id ? "Hide Logs" : "Delivery Logs"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteMutation.mutate(wh.id)}
                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedWebhookId && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-5 py-3 text-xs font-semibold text-zinc-700">
            Recent Deliveries
          </div>
          {deliveries.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-zinc-500">
              No webhook deliveries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-zinc-100 bg-zinc-50 text-zinc-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">HTTP</th>
                    <th className="px-4 py-2 font-medium">Latency</th>
                    <th className="px-4 py-2 font-medium">Attempts</th>
                    <th className="px-4 py-2 font-medium">When</th>
                    <th className="px-4 py-2 text-right font-medium">Replay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-2.5">
                        <Badge
                          tone={
                            d.status === "succeeded"
                              ? "success"
                              : d.status === "failed"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {d.status}
                        </Badge>
                      </td>
                      <td className="tabular-nums px-4 py-2.5 font-mono">
                        {d.httpStatus ?? "—"}
                      </td>
                      <td className="tabular-nums px-4 py-2.5 font-mono">
                        {d.latencyMs !== null ? `${d.latencyMs}ms` : "—"}
                      </td>
                      <td className="tabular-nums px-4 py-2.5">{d.attemptCount}</td>
                      <td className="px-4 py-2.5 text-zinc-500">
                        {formatRelativeTime(d.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => replayMutation.mutate(d.id)}
                          disabled={replayMutation.isPending}
                        >
                          <RefreshCw className="h-3 w-3" />
                          Replay
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={revealedSecret !== null}
        title="Webhook signing secret"
        description="Store this secret to verify X-Formsy-Signature HMAC headers. Shown once."
        onClose={() => setRevealedSecret(null)}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
            <code className="break-all font-mono text-xs text-zinc-950">
              {revealedSecret ?? ""}
            </code>
            <CopyButton value={revealedSecret ?? ""} />
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setRevealedSecret(null)}>Done</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
