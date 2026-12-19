import type { R2Bucket } from "@cloudflare/workers-types";
import {
  getEffectiveAllowedMimeTypes,
  getPlan,
  type FormFieldDefinition,
  type PlanTier,
} from "@formsy/shared";
import { randomToken, sha256Hex } from "../crypto";
import {
  detectMimeFromMagicBytes,
  hasDisallowedExtension,
  sanitizeFilename,
} from "../security";

export interface ParsedUploadedFile {
  fieldKey: string;
  originalName: string;
  declaredMimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
}

export interface StagedFileMetadata {
  fieldKey: string;
  r2ObjectKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string;
}

export interface FileValidationFailure {
  ok: false;
  code: "FILE_TYPE_NOT_ALLOWED" | "FILE_TOO_LARGE" | "STORAGE_QUOTA_EXCEEDED";
  message: string;
  fieldKey: string;
}

export interface ValidatedFileRecord extends StagedFileMetadata {
  bytes: Uint8Array;
}

export async function validateAndPrepareFiles(params: {
  files: readonly ParsedUploadedFile[];
  schemaFields: readonly FormFieldDefinition[];
  planTier: PlanTier;
  currentStorageBytes: number;
  formId: string;
  submissionId: string;
}): Promise<{ ok: true; files: ValidatedFileRecord[]; totalBytes: number } | FileValidationFailure> {
  const plan = getPlan(params.planTier);
  const fieldMap = new Map(
    params.schemaFields.filter((f) => f.type === "file").map((f) => [f.key, f])
  );

  let cumulativeBytes = 0;
  const prepared: ValidatedFileRecord[] = [];

  for (const file of params.files) {
    const fieldDef = fieldMap.get(file.fieldKey);
    const maxFileBytes = Math.min(
      fieldDef?.constraints?.maxFileBytes ?? plan.maxFileBytes,
      plan.maxFileBytes
    );
    if (file.sizeBytes > maxFileBytes) {
      return {
        ok: false,
        code: "FILE_TOO_LARGE",
        fieldKey: file.fieldKey,
        message: `File "${file.originalName}" exceeds maximum allowed size of ${Math.floor(maxFileBytes / (1024 * 1024))} MB`,
      };
    }

    const safeName = sanitizeFilename(file.originalName);
    if (hasDisallowedExtension(safeName)) {
      return {
        ok: false,
        code: "FILE_TYPE_NOT_ALLOWED",
        fieldKey: file.fieldKey,
        message: `Executable or script file "${safeName}" is not allowed`,
      };
    }

    const detectedMime = detectMimeFromMagicBytes(file.bytes, file.declaredMimeType);
    if (!detectedMime) {
      return {
        ok: false,
        code: "FILE_TYPE_NOT_ALLOWED",
        fieldKey: file.fieldKey,
        message: `File "${safeName}" failed magic-byte type verification`,
      };
    }

    const allowedMimes = fieldDef ? getEffectiveAllowedMimeTypes(fieldDef) : [];
    if (allowedMimes.length > 0 && !allowedMimes.includes(detectedMime)) {
      return {
        ok: false,
        code: "FILE_TYPE_NOT_ALLOWED",
        fieldKey: file.fieldKey,
        message: `File type "${detectedMime}" is not allowed for field "${file.fieldKey}"`,
      };
    }

    cumulativeBytes += file.sizeBytes;
    if (params.currentStorageBytes + cumulativeBytes > plan.maxStorageBytes) {
      return {
        ok: false,
        code: "STORAGE_QUOTA_EXCEEDED",
        fieldKey: file.fieldKey,
        message: `Uploading "${safeName}" would exceed your ${plan.name} plan storage quota`,
      };
    }

    const checksum = await sha256Hex(file.bytes);
    const r2ObjectKey = `forms/${params.formId}/${params.submissionId}/${randomToken(12)}-${safeName}`;
    prepared.push({
      fieldKey: file.fieldKey,
      r2ObjectKey,
      originalName: safeName,
      mimeType: detectedMime,
      sizeBytes: file.sizeBytes,
      sha256Checksum: checksum,
      bytes: file.bytes,
    });
  }

  return { ok: true, files: prepared, totalBytes: cumulativeBytes };
}

export async function uploadFilesToR2(
  bucket: R2Bucket,
  files: readonly ValidatedFileRecord[]
): Promise<void> {
  const uploadedKeys: string[] = [];
  try {
    for (const file of files) {
      await bucket.put(file.r2ObjectKey, file.bytes, {
        httpMetadata: {
          contentType: file.mimeType,
          contentDisposition: `attachment; filename="${file.originalName}"`,
        },
        customMetadata: {
          sha256: file.sha256Checksum,
          fieldKey: file.fieldKey,
        },
      });
      uploadedKeys.push(file.r2ObjectKey);
    }
  } catch (err) {
    await Promise.allSettled(uploadedKeys.map((key) => bucket.delete(key)));
    throw err;
  }
}

export async function deleteFilesFromR2(
  bucket: R2Bucket,
  keys: readonly string[]
): Promise<void> {
  if (keys.length === 0) return;
  await Promise.allSettled(keys.map((key) => bucket.delete(key)));
}
