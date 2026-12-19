import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis/cloudflare";
import { getPlan, type PlanTier } from "@formsy/shared";
import type { WorkerBindings } from "../env";

const isolateCache = new Map<string, number>();

export interface RateLimitDecision {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

export interface RateLimitService {
  checkIngestionIp: (formId: string, ip: string, limitPerMin: number) => Promise<RateLimitDecision>;
  checkIngestionFormBurst: (formId: string, planTier: PlanTier) => Promise<RateLimitDecision>;
  checkAuthRoute: (ip: string, action: string) => Promise<RateLimitDecision>;
  checkApiAction: (userId: string, action: string, limitPerMin?: number) => Promise<RateLimitDecision>;
}

export function createRateLimitService(env: Pick<WorkerBindings, "UPSTASH_REDIS_REST_URL" | "UPSTASH_REDIS_REST_TOKEN">): RateLimitService {
  const redis = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });

  const ipLimiters = new Map<number, Ratelimit>();
  const burstLimiters = new Map<PlanTier, Ratelimit>();

  const getIpLimiter = (limitPerMin: number): Ratelimit => {
    const existing = ipLimiters.get(limitPerMin);
    if (existing) return existing;
    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limitPerMin, "60 s"),
      prefix: `formsy:rl:ip:${limitPerMin}`,
      ephemeralCache: isolateCache,
    });
    ipLimiters.set(limitPerMin, limiter);
    return limiter;
  };

  const getBurstLimiter = (planTier: PlanTier): Ratelimit => {
    const existing = burstLimiters.get(planTier);
    if (existing) return existing;
    const plan = getPlan(planTier);
    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(plan.formBurstPerMin, "60 s"),
      prefix: `formsy:rl:form:${planTier}`,
      ephemeralCache: isolateCache,
    });
    burstLimiters.set(planTier, limiter);
    return limiter;
  };

  const authLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "60 s"),
    prefix: "formsy:rl:auth",
    ephemeralCache: isolateCache,
  });

  const apiActionLimiters = new Map<number, Ratelimit>();
  const getApiActionLimiter = (limitPerMin: number): Ratelimit => {
    const existing = apiActionLimiters.get(limitPerMin);
    if (existing) return existing;
    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limitPerMin, "60 s"),
      prefix: `formsy:rl:api:${limitPerMin}`,
      ephemeralCache: isolateCache,
    });
    apiActionLimiters.set(limitPerMin, limiter);
    return limiter;
  };

  return {
    checkIngestionIp: async (formId, ip, limitPerMin) => {
      const res = await getIpLimiter(limitPerMin).limit(`${formId}:${ip}`);
      return {
        success: res.success,
        limit: res.limit,
        remaining: res.remaining,
        reset: res.reset,
      };
    },
    checkIngestionFormBurst: async (formId, planTier) => {
      const res = await getBurstLimiter(planTier).limit(formId);
      return {
        success: res.success,
        limit: res.limit,
        remaining: res.remaining,
        reset: res.reset,
      };
    },
    checkAuthRoute: async (ip, action) => {
      const res = await authLimiter.limit(`${action}:${ip}`);
      return {
        success: res.success,
        limit: res.limit,
        remaining: res.remaining,
        reset: res.reset,
      };
    },
    checkApiAction: async (userId, action, limitPerMin = 60) => {
      const res = await getApiActionLimiter(limitPerMin).limit(`${action}:${userId}`);
      return {
        success: res.success,
        limit: res.limit,
        remaining: res.remaining,
        reset: res.reset,
      };
    },
  };
}

export function applyRateLimitHeaders(headers: Headers, decision: RateLimitDecision): void {
  const retryAfterSec = Math.max(1, Math.ceil((decision.reset - Date.now()) / 1000));
  headers.set("RateLimit-Limit", String(decision.limit));
  headers.set("RateLimit-Remaining", String(Math.max(0, decision.remaining)));
  headers.set("RateLimit-Reset", String(Math.ceil(decision.reset / 1000)));
  if (!decision.success) {
    headers.set("Retry-After", String(retryAfterSec));
  }
}
