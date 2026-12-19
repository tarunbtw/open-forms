import type { R2Bucket } from "@cloudflare/workers-types";
import { z } from "zod";

export interface WorkerBindings {
  FILES_BUCKET: R2Bucket;
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  APP_URL: string;
  TRUSTED_ORIGINS?: string;
  ENCRYPTION_MASTER_KEY: string;
  DOWNLOAD_SIGNING_SECRET: string;
  UPSTASH_REDIS_REST_URL: string;
  UPSTASH_REDIS_REST_TOKEN: string;
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
  DODO_API_KEY: string;
  DODO_WEBHOOK_SECRET: string;
  DODO_ENVIRONMENT: "test_mode" | "live_mode";
  DODO_PRO_PRODUCT_ID: string;
  DODO_SCALE_PRODUCT_ID: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return trimmed;
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const isLocal =
    trimmed.startsWith("localhost") ||
    trimmed.startsWith("127.0.0.1") ||
    trimmed.startsWith("0.0.0.0");
  return `${isLocal ? "http" : "https"}://${trimmed}`;
}

export function parseTrustedOrigins(env: Pick<WorkerBindings, "APP_URL" | "BETTER_AUTH_URL" | "TRUSTED_ORIGINS">): string[] {
  const origins = new Set<string>();
  const candidates = [
    env.APP_URL,
    env.BETTER_AUTH_URL,
    ...(env.TRUSTED_ORIGINS ? env.TRUSTED_ORIGINS.split(",") : []),
  ];
  for (const item of candidates) {
    const normalized = normalizeUrl(item);
    if (!normalized) continue;
    try {
      origins.add(new URL(normalized).origin);
    } catch {
      continue;
    }
  }
  return Array.from(origins);
}

const envValidationSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(16),
  BETTER_AUTH_URL: z.string().min(1),
  APP_URL: z.string().min(1),
  ENCRYPTION_MASTER_KEY: z.string().min(16),
  DOWNLOAD_SIGNING_SECRET: z.string().min(16),
  UPSTASH_REDIS_REST_URL: z.string().url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM_EMAIL: z.string().min(3),
  DODO_API_KEY: z.string().min(1),
  DODO_WEBHOOK_SECRET: z.string().min(1),
  DODO_ENVIRONMENT: z.enum(["test_mode", "live_mode"]).default("test_mode"),
  DODO_PRO_PRODUCT_ID: z.string().min(1),
  DODO_SCALE_PRODUCT_ID: z.string().min(1),
});

export function validateWorkerEnv(env: WorkerBindings): { valid: boolean; missing: string[] } {
  const parsed = envValidationSchema.safeParse(env);
  if (parsed.success) {
    return { valid: true, missing: [] };
  }
  const missing = Array.from(
    new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "env")))
  );
  return { valid: false, missing };
}
