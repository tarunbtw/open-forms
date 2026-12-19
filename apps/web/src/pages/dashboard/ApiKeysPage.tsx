import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge, Button, CopyButton, Input, Label, Modal } from "../../components/ui/primitives";
import { EmptySocketSticker } from "../../components/ui/stickers";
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
    mutationFn: (id: string) => apiRequest(`/api/keys/${id}`, { method: "DELETE" }),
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
          <h1 className="text-4xl font-bold tracking-[-0.035em] text-foreground">API Keys</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Secret keys (<span className="font-mono text-xs">fms_sk_live_*</span>) are hashed with
            SHA-256 at rest and shown only once.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Create secret key
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {keys.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
            <EmptySocketSticker />
            <p className="text-sm font-bold text-foreground">No secret API keys yet</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Create one to authenticate backend proxy submissions via{" "}
              <span className="font-mono">FORMSY_SECRET_KEY</span>.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Prefix</th>
                  <th className="px-5 py-3">Scope</th>
                  <th className="px-5 py-3">Last used</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-[13px]">
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td className="px-5 py-3 font-semibold text-foreground">{k.name}</td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">
                      {k.keyPrefix}••••
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone="neutral">
                        {k.scopedFormIds && k.scopedFormIds.length > 0
                          ? `${k.scopedFormIds.length} form(s)`
                          : "All forms"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-xs text-muted-foreground">
                      {k.lastUsedAt ? formatRelativeTime(k.lastUsedAt) : "Never"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => revokeMutation.mutate(k.id)}
                        className="text-destructive hover:bg-destructive/10"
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
            <Label htmlFor="api-key-name">Key Name</Label>
            <Input
              id="api-key-name"
              name="keyName"
              required
              placeholder="Next.js Production Proxy"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {forms.length > 0 && (
            <div>
              <Label>Restrict to specific forms (optional)</Label>
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-border p-3">
                {forms.map((form) => (
                  <label key={form.id} className="flex items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={scopedFormIds.includes(form.id)}
                      onChange={() => toggleFormScope(form.id)}
                    />
                    <span>{form.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {form.publicId}
                    </span>
                  </label>
                ))}
              </div>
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
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 p-3">
            <code className="break-all font-mono text-xs text-foreground">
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
