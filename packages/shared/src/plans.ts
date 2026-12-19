import type { PlanTier } from "./constants";

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  monthlySubmissions: number;
  maxForms: number | null;
  maxStorageBytes: number;
  maxFileBytes: number;
  maxWebhooksPerForm: number;
  retentionDays: number | null;
  formBurstPerMin: number;
  encryptedFields: boolean;
  csvJsonExport: boolean;
  features: readonly string[];
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: "free",
    name: "Free",
    tagline: "For side projects, launches, and initial testing.",
    monthlyPriceUsd: 0,
    monthlySubmissions: 250,
    maxForms: 3,
    maxStorageBytes: 100 * MB,
    maxFileBytes: 5 * MB,
    maxWebhooksPerForm: 1,
    retentionDays: 30,
    formBurstPerMin: 60,
    encryptedFields: true,
    csvJsonExport: true,
    features: [
      "250 clean submissions / month (hard cap)",
      "3 active forms",
      "100 MB file storage (5 MB / file)",
      "1 HMAC webhook per form",
      "30-day submission retention",
      "AES-256-GCM sensitive field encryption",
      "Smart cooldown & digest owner emails",
      "CSV & JSON exports",
    ],
  },
  pro: {
    tier: "pro",
    name: "Pro",
    tagline: "For production apps, client sites, and growing SaaS.",
    monthlyPriceUsd: 19,
    monthlySubmissions: 10_000,
    maxForms: 25,
    maxStorageBytes: 10 * GB,
    maxFileBytes: 25 * MB,
    maxWebhooksPerForm: 5,
    retentionDays: 365,
    formBurstPerMin: 600,
    encryptedFields: true,
    csvJsonExport: true,
    features: [
      "10,000 clean submissions / month (hard cap)",
      "25 active forms",
      "10 GB file storage (25 MB / file)",
      "5 HMAC webhooks per form",
      "365-day submission retention",
      "AES-256-GCM sensitive field encryption",
      "Smart cooldown & digest owner emails",
      "Priority edge burst limits (600 req/min)",
    ],
  },
  scale: {
    tier: "scale",
    name: "Scale",
    tagline: "For high-volume ingestion pipelines and strict compliance.",
    monthlyPriceUsd: 59,
    monthlySubmissions: 100_000,
    maxForms: null,
    maxStorageBytes: 100 * GB,
    maxFileBytes: 100 * MB,
    maxWebhooksPerForm: 20,
    retentionDays: null,
    formBurstPerMin: 3_000,
    encryptedFields: true,
    csvJsonExport: true,
    features: [
      "100,000 clean submissions / month (hard cap)",
      "Unlimited active forms",
      "100 GB file storage (100 MB / file)",
      "20 HMAC webhooks per form",
      "Unlimited submission retention",
      "AES-256-GCM sensitive field encryption",
      "Smart cooldown & digest owner emails",
      "High-throughput burst limits (3,000 req/min)",
    ],
  },
};

export const PLAN_LIST: readonly PlanDefinition[] = [PLANS.free, PLANS.pro, PLANS.scale];

export function getPlan(tier: PlanTier): PlanDefinition {
  return PLANS[tier];
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < GB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${(bytes / GB).toFixed(2)} GB`;
}
