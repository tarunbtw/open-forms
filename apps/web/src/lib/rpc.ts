import { hc } from "hono/client";
import type { AppType } from "@formsy/api";
import { API_BASE_URL } from "./config";

export const rpcClient = hc<AppType>(API_BASE_URL, {
  init: {
    credentials: "include",
  },
});

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors?: Record<string, string[]>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    if (fieldErrors) {
      this.fieldErrors = fieldErrors;
    }
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }
  if (!response.ok) {
    const errObj = parsed["error"] as
      | { code?: string; message?: string; fieldErrors?: Record<string, string[]> }
      | undefined;
    throw new ApiClientError(
      response.status,
      errObj?.code ?? "REQUEST_FAILED",
      errObj?.message ?? `Request failed with HTTP ${response.status}`,
      errObj?.fieldErrors
    );
  }
  return parsed as T;
}
