function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return "http://127.0.0.1:3000";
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

export const API_BASE_URL = normalizeBaseUrl(
  import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000"
);
