const RETRY_BACKOFF_SECONDS = [60, 300, 900, 3600, 21600] as const;

export function buildNextRetryDate(
  attemptNumber: number,
  now = new Date(),
): Date {
  const index = Math.min(
    Math.max(0, attemptNumber - 1),
    RETRY_BACKOFF_SECONDS.length - 1,
  );
  const seconds = RETRY_BACKOFF_SECONDS[index] ?? 3600;
  return new Date(now.getTime() + seconds * 1000);
}
