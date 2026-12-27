import type {
  CaptchaProvider,
  EmailNotifyMode,
  FormFieldDefinition,
  PlanTier,
  SubmissionStatus,
  SubscriptionStatus,
  ValidationMode,
} from "@open-forms/shared";

export interface FormStats {
  formId: string;
  totalClean: number;
  unreadCount: number;
  spamCount: number;
}

export interface FormRecord {
  id: string;
  publicId: string;
  publishableKey: string;
  userId: string;
  name: string;
  slug: string;
  isActive: boolean;
  validationMode: ValidationMode;
  activeSchemaVersionId: string | null;
  allowedOrigins: string[];
  redirectUrl: string | null;
  honeypotField: string;
  captchaProvider: CaptchaProvider;
  captchaSiteKey: string | null;
  hasCaptchaSecret: boolean;
  gdprAnonymizeIp: boolean;
  retentionDays: number | null;
  rateLimitPerIpPerMin: number;
  emailNotifyMode: EmailNotifyMode;
  emailRecipients: string[];
  cooldownMinutes: number;
  lastInstantEmailAt: string | null;
  pendingDigestCount: number;
  createdAt: string;
  updatedAt: string;
  stats?: FormStats;
}

export interface SchemaVersionRecord {
  id: string;
  formId: string;
  version: number;
  fields: FormFieldDefinition[];
  createdAt: string;
}

export interface SubmissionFileRecord {
  id: string;
  fieldKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum?: string;
  downloadUrl?: string;
}

export interface SubmissionRecord {
  id: string;
  formId: string;
  schemaVersionId: string;
  status: SubmissionStatus;
  payload: Record<string, unknown>;
  encryptedFieldKeys: string[];
  decryptedFields?: Record<string, string> | null;
  files: SubmissionFileRecord[];
  spamScore: number;
  spamReasons: string[];
  submitterIp: string | null;
  country: string | null;
  userAgent: string | null;
  origin: string | null;
  createdAt: string;
}

export interface RejectionRecord {
  id: string;
  formId: string;
  reasonCode: string;
  httpStatus: number;
  fieldErrors: Record<string, string[]> | null;
  origin: string | null;
  ipMasked: string | null;
  createdAt: string;
}

export interface WebhookEndpointRecord {
  id: string;
  formId: string;
  url: string;
  isActive: boolean;
  events: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WebhookDeliveryRecord {
  id: string;
  webhookEndpointId: string;
  submissionId: string;
  status: "pending" | "succeeded" | "failed";
  attemptCount: number;
  httpStatus: number | null;
  responseBody: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopedFormIds: string[] | null;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface OverviewResponse {
  plan: {
    tier: PlanTier;
    name: string;
    monthlySubmissions: number;
    maxForms: number | null;
    maxStorageBytes: number;
  };
  usage: {
    periodKey: string;
    acceptedCount: number;
    spamCount: number;
    storageBytes: number;
    activeForms: number;
  };
  timeseries: Array<{ day: string; clean: number; spam: number }>;
}

export interface BillingResponse {
  subscription: {
    planTier: PlanTier;
    status: SubscriptionStatus;
    hasPortal: boolean;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  };
  plan: {
    tier: PlanTier;
    name: string;
    monthlyPriceUsd: number;
    monthlySubmissions: number;
    maxForms: number | null;
    maxStorageBytes: number;
    maxFileBytes: number;
    maxWebhooksPerForm: number;
    retentionDays: number | null;
  };
  usage: {
    periodKey: string;
    acceptedCount: number;
    spamCount: number;
    storageBytes: number;
    activeForms: number;
  };
}
