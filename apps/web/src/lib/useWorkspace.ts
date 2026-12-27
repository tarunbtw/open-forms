import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { loadForms, saveForms, type Form, type Entry } from "./preview";

type Registered = { id: string; path: string; entries: Entry[] };
function scope() {
  const key = "open-forms.local-scope";
  const id = localStorage.getItem(key) ?? crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}
export function useWorkspace() {
  const [forms, setForms] = useState(loadForms);
  const definitions = forms.map(({ id, fields, version = 0 }) => ({
    id,
    fields,
    version,
  }));
  const query = useQuery({
    queryKey: ["local-forms", definitions],
    queryFn: async ({ signal }): Promise<Registered[]> => {
      const response = await fetch("/__demo/forms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Open-Forms": "local",
        },
        body: JSON.stringify({ scope: scope(), forms: definitions }),
        signal,
      });
      if (!response.ok) throw Error("Local server unavailable");
      return response.json();
    },
    retry: false,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  useEffect(() => {
    if (!query.data) return;
    setForms((current) => {
      let changed = false;
      const next = current.map((form) => {
        const received =
          query.data.find((f) => f.id === form.id)?.entries ?? [];
        const fresh = received.filter(
          (e) => !form.entries.some((row) => row.id === e.id),
        );
        if (!fresh.length) return form;
        changed = true;
        return { ...form, entries: [...fresh, ...form.entries] };
      });
      return changed ? next : current;
    });
  }, [query.data]);
  useEffect(() => {
    try {
      saveForms(forms);
    } catch {
      toast.error(
        "Browser storage is full. Export your responses before closing.",
      );
    }
  }, [forms]);
  function update(form: Form) {
    setForms((prev) =>
      prev.some((f) => f.id === form.id)
        ? prev.map((f) => (f.id === form.id ? form : f))
        : [form, ...prev],
    );
  }
  return { forms, update, query };
}
