import { KEY_PREFIXES } from "@open-forms/shared";
import type { EncryptedEnvelope } from "../db/schema";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBase64Url(input: string): string {
  return bytesToBase64(encoder.encode(input))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return decoder.decode(base64ToBytes(padded + "=".repeat(padLen)));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function randomToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes)
    .replace(/\+/g, "")
    .replace(/\//g, "")
    .replace(/=+$/g, "");
}

export function generateApiKey(kind: "publishable" | "secret" | "webhookSecret"): string {
  const prefix = KEY_PREFIXES[kind];
  return `${prefix}${randomToken(24)}`;
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data = typeof input === "string" ? encoder.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(data));
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(encoder.encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, toArrayBuffer(encoder.encode(message)));
  return bytesToHex(new Uint8Array(sig));
}

export async function hmacSha256Base64(secretBytes: Uint8Array, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(secretBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, toArrayBuffer(encoder.encode(message)));
  return bytesToBase64(new Uint8Array(sig));
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importAesKey(masterKeyBase64: string): Promise<CryptoKey> {
  let raw: Uint8Array;
  try {
    raw = base64ToBytes(masterKeyBase64);
  } catch {
    raw = encoder.encode(masterKeyBase64);
  }
  if (raw.byteLength !== 32) {
    const derived = await crypto.subtle.digest("SHA-256", toArrayBuffer(raw));
    raw = new Uint8Array(derived);
  }
  return crypto.subtle.importKey("raw", toArrayBuffer(raw), { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptAesGcm(
  plaintext: string,
  masterKeyBase64: string
): Promise<EncryptedEnvelope> {
  const key = await importAesKey(masterKeyBase64);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), tagLength: 128 },
    key,
    toArrayBuffer(encoder.encode(plaintext))
  );
  const full = new Uint8Array(encrypted);
  const tagStart = full.byteLength - 16;
  const ciphertext = full.slice(0, tagStart);
  const tag = full.slice(tagStart);
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
    tag: bytesToBase64(tag),
  };
}

export async function decryptAesGcm(
  envelope: EncryptedEnvelope,
  masterKeyBase64: string
): Promise<string> {
  const key = await importAesKey(masterKeyBase64);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const tag = base64ToBytes(envelope.tag);
  const combined = new Uint8Array(ciphertext.byteLength + tag.byteLength);
  combined.set(ciphertext, 0);
  combined.set(tag, ciphertext.byteLength);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), tagLength: 128 },
    key,
    toArrayBuffer(combined)
  );
  return decoder.decode(decrypted);
}

export async function signWebhookPayload(
  secret: string,
  timestampSec: number,
  rawBody: string
): Promise<string> {
  const sig = await hmacSha256Hex(secret, `${timestampSec}.${rawBody}`);
  return `t=${timestampSec},v1=${sig}`;
}

export async function verifyWebhookSignature(
  secret: string,
  signatureHeader: string | null,
  rawBody: string,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  if (!signatureHeader) {
    return false;
  }
  const parts = new Map<string, string>();
  for (const segment of signatureHeader.split(",")) {
    const idx = segment.indexOf("=");
    if (idx === -1) continue;
    const key = segment.slice(0, idx).trim();
    const val = segment.slice(idx + 1).trim();
    parts.set(key, val);
  }
  const tsRaw = parts.get("t");
  const sig = parts.get("v1");
  if (!tsRaw || !sig) {
    return false;
  }
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > toleranceSec) {
    return false;
  }
  const expected = await hmacSha256Hex(secret, `${ts}.${rawBody}`);
  return timingSafeEqualStrings(expected, sig);
}

export async function verifyStandardWebhookSignature(
  secret: string,
  webhookId: string | null,
  webhookTimestamp: string | null,
  webhookSignature: string | null,
  rawBody: string,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return false;
  }
  const ts = Number(webhookTimestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > toleranceSec) {
    return false;
  }
  const normalized = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  let secretBytes: Uint8Array;
  try {
    secretBytes = base64ToBytes(normalized);
  } catch {
    secretBytes = encoder.encode(normalized);
  }
  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const expected = await hmacSha256Base64(secretBytes, signedContent);
  const candidates = webhookSignature.split(" ");
  for (const candidate of candidates) {
    const commaIdx = candidate.indexOf(",");
    if (commaIdx === -1) continue;
    const version = candidate.slice(0, commaIdx);
    const sig = candidate.slice(commaIdx + 1);
    if (version === "v1" && timingSafeEqualStrings(expected, sig)) {
      return true;
    }
  }
  return false;
}

export interface DownloadTokenClaims {
  fileId: string;
  userId: string;
  exp: number;
}

export async function signDownloadToken(
  claims: DownloadTokenClaims,
  secret: string
): Promise<string> {
  const payload = toBase64Url(JSON.stringify(claims));
  const sig = await hmacSha256Hex(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifyDownloadToken(
  token: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<DownloadTokenClaims | null> {
  const dotIdx = token.indexOf(".");
  if (dotIdx === -1) {
    return null;
  }
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) {
    return null;
  }
  const expected = await hmacSha256Hex(secret, payload);
  if (!timingSafeEqualStrings(expected, sig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fromBase64Url(payload)) as Partial<DownloadTokenClaims>;
    if (
      typeof parsed.fileId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < nowSec) {
      return null;
    }
    return {
      fileId: parsed.fileId,
      userId: parsed.userId,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}
