import {
  useMutation,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Form, Draft, LifecycleAction, Summary, Item } from "./forms";

type Page<T> = { items: T[]; nextCursor: string | null; head?: string | null };
type Stats = {
  formLimit: number;
  submissionLimit: number;
  totalForms: number;
  monthlySubmissions: number;
  forms: number;
  submissions: number;
  unread: number;
  today: number;
  recent: Item[];
};
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export function useDebounce(input: string) {
  const [value, set] = useState(input);
  useEffect(() => {
    const timer = setTimeout(() => set(input), 250);
    return () => clearTimeout(timer);
  }, [input]);
  return value.trim();
}
export function useRequest(userId: string) {
  const client = useQueryClient();
  return async function request<T>(
    path: string,
    method = "GET",
    data?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const response = await fetch("/api" + path, {
      method,
      headers: {
        "X-Workspace-User": userId,
        "Content-Type": "application/json",
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
      ...(signal ? { signal } : {}),
    });
    if (response.status === 401) {
      client.clear();
      window.location.replace("/login");
      throw Error("Session expired");
    }
    if (response.status === 204) return undefined as T;
    const body = await response.json();
    if (!response.ok)
      throw Error(body.error ?? "Unable to complete the request");
    return body;
  };
}
export function useFormList(
  userId: string,
  archived: boolean,
  q = "",
  enabled = true,
) {
  const request = useRequest(userId);
  const result = useInfiniteQuery({
    queryKey: ["workspace", userId, "forms", archived, q],
    enabled,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      request<Page<Summary>>(
        "/forms?" +
          new URLSearchParams({
            archived: String(archived),
            q,
            ...(pageParam ? { cursor: pageParam } : {}),
          }),
        "GET",
        undefined,
        signal,
      ),
    getNextPageParam: (page) => page.nextCursor,
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      query.state.data?.pages.length === 1 && !archived && !q ? 15000 : false,
  });
  return { ...result, items: result.data?.pages.flatMap((p) => p.items) ?? [] };
}
export function useInbox(
  userId: string,
  formId: string | undefined,
  q: string,
  unread: boolean,
) {
  const request = useRequest(userId);
  const client = useQueryClient();
  const key = ["entries", userId, formId ?? "all", q, unread];
  const path = formId ? "/forms/" + formId + "/submissions" : "/submissions";
  const filters = { q, unread: String(unread) };
  const feed = useInfiniteQuery({
    queryKey: key,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      request<Page<Item>>(
        path +
          "?" +
          new URLSearchParams({
            ...filters,
            ...(pageParam ? { cursor: pageParam } : {}),
          }),
        "GET",
        undefined,
        signal,
      ),
    getNextPageParam: (page) => page.nextCursor,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    gcTime: 0,
  });
  const first = feed.data?.pages[0];
  const head = first?.head;
  const probe = useQuery({
    queryKey: ["new", ...key, head],
    enabled: !!first,
    queryFn: ({ signal }) =>
      request<Page<Item>>(
        path +
          "?" +
          new URLSearchParams({
            ...filters,
            limit: "1",
            ...(head ? { since: head } : {}),
          }),
        "GET",
        undefined,
        signal,
      ),
    refetchInterval: 10000,
    gcTime: 0,
  });
  return {
    ...feed,
    items: feed.data?.pages.flatMap((p) => p.items) ?? [],
    hasNew: !!probe.data?.items.length,
    refresh: () => client.resetQueries({ queryKey: key, exact: true }),
    exportUrl: "/api" + path + "/export?",
  };
}
export function useWorkspace(userId: string, formId?: string) {
  const client = useQueryClient();
  const key = ["workspace", userId];
  const request = useRequest(userId);
  const query = useFormList(userId, false);
  const stats = useQuery({
    queryKey: [...key, "dashboard", zone],
    queryFn: ({ signal }) =>
      request<Stats>(
        "/dashboard?zone=" + encodeURIComponent(zone),
        "GET",
        undefined,
        signal,
      ),
    refetchInterval: 10000,
  });
  const detail = useQuery({
    queryKey: [...key, "form", formId],
    enabled: !!formId,
    queryFn: ({ signal }) =>
      request<Form>("/forms/" + formId, "GET", undefined, signal).catch(
        (error) => {
          if (error.message === "Form not found") return null;
          throw error;
        },
      ),
    refetchInterval: 15000,
  });
  function invalidate() {
    void client.invalidateQueries({ queryKey: key });
  }
  const save = useMutation({
    mutationFn: ({ id, ...input }: Draft) =>
      request<Form>(
        "/forms" + (id ? "/" + id : ""),
        id ? "PATCH" : "POST",
        input,
      ),
    onSuccess: (form) => {
      client.setQueryData<Form>([...key, "form", form.id], (old) => ({
        ...old,
        ...form,
      }));
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const lifecycle = useMutation({
    mutationFn: ({ form, action }: { form: Form; action: LifecycleAction }) =>
      request<Partial<Form>>(
        "/forms/" + form.id + "/" + action,
        "POST",
        action === "regenerate" ? { expectedPublicId: form.publicId } : {},
      ),
    onSuccess: async (updated, { form, action }) => {
      await client.cancelQueries({ queryKey: [...key, "form", form.id] });
      client.setQueryData<Form>([...key, "form", form.id], (old) => ({
        ...(old ?? form),
        ...updated,
      }));
      if (action === "archive" || action === "restore")
        void client.resetQueries({ queryKey: ["entries", userId, "all"] });
    },
    onError: (error) => toast.error(error.message),
    onSettled: invalidate,
  });
  const read = useMutation({
    mutationFn: ({ formId, id }: { formId: string; id: string }) =>
      request("/forms/" + formId + "/submissions/" + id + "/read", "PATCH"),
    onSuccess: (_, { id }) => {
      for (const item of client
        .getQueryCache()
        .findAll({ queryKey: ["entries", userId] })) {
        const unread = item.queryKey[4];
        client.setQueryData<{ pages: Page<Item>[] }>(
          item.queryKey,
          (old) =>
            old && {
              ...old,
              pages: old.pages.map((p) => ({
                ...p,
                items: p.items.flatMap((row) =>
                  row.entry.id !== id
                    ? [row]
                    : unread
                      ? []
                      : [{ ...row, entry: { ...row.entry, read: true } }],
                ),
              })),
            },
        );
      }
      void client.invalidateQueries({ queryKey: [...key, "dashboard"] });
    },
    onError: () => toast.error("Could not mark submission as read."),
  });
  return { query, detail, stats, save, read, lifecycle };
}
