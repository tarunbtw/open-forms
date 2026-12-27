const defaults = {
  windowMs: 60_000,
  perAddress: 60,
  perForm: 120,
  perAddressAndForm: 20,
  maxBuckets: 30_000,
};

export function submissionLimiter(
  options: Partial<typeof defaults> = {},
  clock = () => performance.now(),
) {
  const limits = { ...defaults, ...options };
  const buckets = new Map<string, number[]>();
  return (address: string, form: string) => {
    const now = clock();
    const cutoff = now - limits.windowMs;
    for (const [key, times] of buckets) {
      if (times.at(-1)! > cutoff) break;
      buckets.delete(key);
    }
    const rules: [string, number][] = [
      ["ip:" + address, limits.perAddress],
      ["form:" + form, limits.perForm],
      ["pair:" + address + "/" + form, limits.perAddressAndForm],
    ];
    const pending = new Map<string, number[]>();
    let retryMs = 0;
    let added = 0;
    for (const [key, limit] of rules) {
      const times = buckets.get(key) ?? [];
      while (times.length && times[0]! <= cutoff) times.shift();
      if (times.length >= limit)
        retryMs = Math.max(retryMs, times[0]! - cutoff);
      if (!buckets.has(key)) added++;
      pending.set(key, times);
    }
    if (retryMs) return Math.ceil(retryMs / 1000);
    if (buckets.size + added > limits.maxBuckets) {
      const oldest = buckets.values().next().value;
      return Math.max(1, Math.ceil(((oldest?.at(-1) ?? now) - cutoff) / 1000));
    }
    for (const [key, times] of pending) {
      times.push(now);
      buckets.delete(key);
      buckets.set(key, times);
    }
    return 0;
  };
}
