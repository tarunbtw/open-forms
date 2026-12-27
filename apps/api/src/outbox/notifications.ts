import type { EmailNotifyMode } from "@open-forms/shared";
export type NotificationDecision =
  | { action: "skip" }
  | { action: "send_instant" }
  | { action: "queue_digest"; nextDigestAt: Date };

export function decideOwnerEmailAction(params: {
  mode: EmailNotifyMode;
  recipients: readonly string[];
  cooldownMinutes: number;
  lastInstantEmailAt: Date | null;
  now?: Date;
}): NotificationDecision {
  const now = params.now ?? new Date();
  if (params.mode === "off" || params.recipients.length === 0) {
    return { action: "skip" };
  }
  if (params.mode === "instant_cooldown") {
    const cooldownMs = Math.max(1, params.cooldownMinutes) * 60_000;
    if (
      !params.lastInstantEmailAt ||
      now.getTime() - params.lastInstantEmailAt.getTime() >= cooldownMs
    ) {
      return { action: "send_instant" };
    }
    return {
      action: "queue_digest",
      nextDigestAt: new Date(params.lastInstantEmailAt.getTime() + cooldownMs),
    };
  }
  if (params.mode === "hourly_digest") {
    const next = new Date(now);
    next.setUTCMinutes(0, 0, 0);
    next.setUTCHours(next.getUTCHours() + 1);
    return { action: "queue_digest", nextDigestAt: next };
  }
  const next = new Date(now);
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + 1);
  return { action: "queue_digest", nextDigestAt: next };
}
