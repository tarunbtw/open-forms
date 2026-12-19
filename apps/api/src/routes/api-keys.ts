import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { createApiKeyInputSchema, ERROR_CODES } from "@formsy/shared";
import { requireSession, type AppVariables } from "../auth/middleware";
import { generateApiKey, sha256Hex } from "../crypto";
import { schema } from "../db/client";
import type { WorkerBindings } from "../env";

export const apiKeyRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .use("*", requireSession)
  .get("/", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const keys = await db
      .select({
        id: schema.apiKeys.id,
        name: schema.apiKeys.name,
        keyPrefix: schema.apiKeys.keyPrefix,
        scopedFormIds: schema.apiKeys.scopedFormIds,
        lastUsedAt: schema.apiKeys.lastUsedAt,
        expiresAt: schema.apiKeys.expiresAt,
        revokedAt: schema.apiKeys.revokedAt,
        createdAt: schema.apiKeys.createdAt,
      })
      .from(schema.apiKeys)
      .where(and(eq(schema.apiKeys.userId, user.id), isNull(schema.apiKeys.revokedAt)))
      .orderBy(desc(schema.apiKeys.createdAt));

    return c.json({ keys });
  })
  .post("/", zValidator("json", createApiKeyInputSchema), async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const input = c.req.valid("json");

    const rawKey = generateApiKey("secret");
    const keyHash = await sha256Hex(rawKey);
    const keyPrefix = rawKey.slice(0, 16);

    const [created] = await db
      .insert(schema.apiKeys)
      .values({
        userId: user.id,
        name: input.name,
        keyPrefix,
        keyHash,
        scopedFormIds: input.scopedFormIds ?? null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      })
      .returning({
        id: schema.apiKeys.id,
        name: schema.apiKeys.name,
        keyPrefix: schema.apiKeys.keyPrefix,
        scopedFormIds: schema.apiKeys.scopedFormIds,
        expiresAt: schema.apiKeys.expiresAt,
        createdAt: schema.apiKeys.createdAt,
      });

    return c.json({ key: created, secretKey: rawKey }, 201);
  })
  .delete("/:id", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;
    const keyId = c.req.param("id");
    const [revoked] = await db
      .update(schema.apiKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(schema.apiKeys.id, keyId), eq(schema.apiKeys.userId, user.id)))
      .returning({ id: schema.apiKeys.id });

    if (!revoked) {
      return c.json(
        { error: { code: ERROR_CODES.NOT_FOUND, message: "API key not found" } },
        404
      );
    }

    return c.json({ revoked: true });
  });
