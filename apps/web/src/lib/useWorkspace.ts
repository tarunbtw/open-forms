import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Form, Draft, LifecycleAction } from "./forms";

export function useWorkspace(userId: string) {
  const key = ["forms", userId];
  async function request<T>(
    path: string,
    method = "GET",
    data?: unknown,
  ): Promise<T> {
    const response = await fetch("/api/forms" + path, {
      method,
      headers: {
        "X-Workspace-User": userId,
        "Content-Type": "application/json",
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    if (response.status === 401) {
      client.clear();
      window.location.replace("/login");
      throw Error("Session expired");
    }
    const body = await response.json();
    if (!response.ok)
      throw Error(body.error ?? "Unable to complete the request");
    return body;
  }

  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: () => request<Form[]>(""),
    refetchInterval: 10000,
    refetchOnWindowFocus: true,
  });
  const save = useMutation({
    mutationFn: ({ id, ...input }: Draft) =>
      request<Omit<Form, "entries">>(
        id ? "/" + id : "",
        id ? "PATCH" : "POST",
        input,
      ),
    onSuccess: (form) => {
      client.setQueryData<Form[]>(key, (forms = []) => [
        {
          ...form,
          entries: forms.find((f) => f.id === form.id)?.entries ?? [],
        },
        ...forms.filter((f) => f.id !== form.id),
      ]);
      void client.invalidateQueries({ queryKey: key });
    },
    onError: (error) => toast.error(error.message),
  });
  const lifecycle = useMutation({
    mutationFn: ({ form, action }: { form: Form; action: LifecycleAction }) =>
      request<Omit<Form, "fields" | "entries">>(
        "/" + form.id + "/" + action,
        "POST",
        action === "regenerate" ? { expectedPublicId: form.publicId } : {},
      ),
    onSuccess: async (updated) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Form[]>(key, (items) =>
        items?.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item,
        ),
      );
    },
    onError: (error) => toast.error(error.message),
    onSettled: (_, __, { action }) => {
      const refresh = client.invalidateQueries({ queryKey: key });
      if (action === "archive") return refresh;
    },
  });
  const read = useMutation({
    mutationFn: ({ formId, id }: { formId: string; id: string }) =>
      request("/" + formId + "/submissions/" + id + "/read", "PATCH"),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
    onError: () => toast.error("Could not mark submission as read."),
  });
  return { forms: query.data ?? [], query, save, read, lifecycle };
}
