import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge, Button, CopyButton, Input, Label, Modal } from "../../components/ui/primitives";
import { formatRelativeTime } from "../../lib/config";
import { apiRequest } from "../../lib/rpc";
import type { ApiKeyRecord, FormRecord } from "../../lib/types";

export function ApiKeysPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [scopedFormIds, setScopedFormIds] = useState<string[]>([]);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const keysQuery = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => apiRequest<{ keys: ApiKeyRecord[] }>("/api/keys"),
  });

  const formsQuery = useQuery({
    queryKey: ["forms"],
    queryFn: () => apiRequest<{ forms: FormRecord[] }>("/api/forms"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ key: ApiKeyRecord; secretKey: string }>("/api/keys", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          scopedFormIds: scopedFormIds.length > 0 ? scopedFormIds : null,
        }),
      }),
    onSuccess: (data) => {
      setRevealedKey(data.secretKey);
      setCreateOpen(false);
      setName("");
      setScopedFormIds([]);
      void queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success("Secret API key created");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to create key");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/keys/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success("API key revoked");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to revoke key");
    },
  });

  const toggleFormScope = (id: string) => {
    setScopedFormIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const keys = keysQuery.data?.keys ?? [];
  const forms = formsQuery.data?.forms ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">API Keys</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Secret keys (<span className="font-mono text-xs">fms_sk_live_*</span>) are hashed with
            SHA-256 at rest and shown only once.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Create Secret Key
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {keys.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <KeyRound className="h-6 w-6 text-zinc-300" />
            <p className="text-sm font-medium text-zinc-900">No secret API keys yet</p>
            <p className="max-w-sm text-xs text-zinc-500">
              Create one to authenticate backend proxy submissions from server routes or
              microservices via <span className="font-mono">FORMSY_SECRET_KEY</span>.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Name</th>
                  <th className="px-5 py-2.5 font-medium">Prefix</th>
                  <th className="px-5 py-2.5 font-medium">Scope</th>
                  <th className="px-5 py-2.5 font-medium">Last used</th>
                  <th className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-[13px]">
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td className="px-5 py-3 font-medium text-zinc-950">{k.name}</td>
                    <td className="px-5 py-3 font-mono text-xs text-zinc-600">
                      {k.keyPrefix}••••
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone="neutral">
                        {k.scopedFormIds && k.scopedFormIds.length > 0
                          ? `${k.scopedFormIds.length} form(s)`
                          : "All forms"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-xs text-zinc-500">
                      {k.lastUsedAt ? formatRelativeTime(k.lastUsedAt) : "Never"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => revokeMutation.mutate(k.id)}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        title="Create Secret API Key"
        description="Store this key in your server .env file. Never expose it in browser bundles."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Key Name</Label>
            <Input
              required
              placeholder="Next.js Production Proxy"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {forms.length > 0 && (
            <div>
              <Label>Restrict to specific forms (optional)</Label>
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-zinc-200 p-2.5">
                {forms.map((form) => (
                  <label
                    key={form.id}
                    className="flex items-center gap-2 text-xs text-zinc-700"
                  >
                    <input
                      type="checkbox"
                      checked={scopedFormIds.includes(form.id)}
                      onChange={() => toggleFormScope(form.id)}
                      className="rounded border-zinc-300"
                    />
                    <span>{form.name}</span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      {form.publicId}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                Leave unchecked to allow all forms on your account.
              </p>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Generating..." : "Generate Key"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={revealedKey !== null}
        title="Save your secret key now"
        description="For security, Formsy only stores the SHA-256 hash. You will not see this value again."
        onClose={() => setRevealedKey(null)}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
            <code className="break-all font-mono text-xs text-zinc-950">
              {revealedKey ?? ""}
            </code>
            <CopyButton value={revealedKey ?? ""} />
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setRevealedKey(null)}>Done</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
