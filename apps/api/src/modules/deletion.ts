import { randomBytes, createHash } from "node:crypto";
import { and, eq, gt, isNull, isNotNull, sql } from "drizzle-orm";
import {
  google,
  verifyGoogleIdToken,
  type GoogleOptions,
} from "better-auth/social-providers";
import type { Database } from "../db/client";
import {
  account,
  deletionChecks as checks,
  forms,
  session,
  user,
  verification,
} from "../db/schema";

const random = () => randomBytes(32).toString("base64url");
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const expiry = () => new Date(Date.now() + 300000);
const live = (id: string) =>
  and(eq(checks.sessionId, id), gt(checks.expiresAt, sql`clock_timestamp()`));
const authorized = (id: string, token: string) =>
  and(live(id), isNull(checks.verifier), eq(checks.digest, hash(token)));

export async function removeForm(
  db: Database,
  owner: string,
  id: string,
  name: string,
  archivedAt: string,
) {
  return db.transaction(async (tx) => {
    const [form] = await tx
      .select()
      .from(forms)
      .where(and(eq(forms.id, id), eq(forms.ownerId, owner)))
      .for("update");
    if (!form) return "missing";
    if (
      form.status !== "archived" ||
      form.archivedAt?.toISOString() !== archivedAt ||
      form.name !== name
    )
      return "changed";
    await tx.delete(forms).where(eq(forms.id, id));
    return "deleted";
  });
}

export async function deletionSummary(
  db: Database,
  owner: string,
  sid: string,
  token: string,
  enabled: boolean,
) {
  const counts = await db.$client.query<{ forms: number; submissions: number }>(
    `select count(*)::int forms, coalesce(sum((
 select count(*) from open_forms.submissions s where s.form_id=f.id
 )),0)::int submissions from open_forms.forms f where f.owner_id=$1`,
    [owner],
  );
  const providers = await db
    .select({ provider: account.providerId })
    .from(account)
    .where(eq(account.userId, owner));
  const [grant] = await db
    .select({ expiresAt: checks.expiresAt })
    .from(checks)
    .where(authorized(sid, token));
  return {
    ...counts.rows[0],
    password: providers.some((p) => p.provider === "credential"),
    google: enabled && providers.some((p) => p.provider === "google"),
    verifiedUntil: grant?.expiresAt ?? null,
  };
}

export async function grantDeletion(db: Database, sessionId: string) {
  const token = random();
  const values = {
    sessionId,
    digest: hash(token),
    verifier: null,
    nonce: null,
    expiresAt: expiry(),
  };
  await db
    .insert(checks)
    .values(values)
    .onConflictDoUpdate({ target: checks.sessionId, set: values });
  return token;
}

export async function beginGoogleCheck(
  db: Database,
  options: GoogleOptions,
  redirectURI: string,
  owner: string,
  sessionId: string,
) {
  const [identity] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, owner), eq(account.providerId, "google")));
  if (!identity) return null;
  const state = "delete." + random();
  const verifier = random(),
    nonce = random();
  const url = await google(options).createAuthorizationURL({
    state,
    codeVerifier: verifier,
    redirectURI,
  });
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("max_age", "0");
  const values = {
    sessionId,
    digest: hash(state),
    verifier,
    nonce,
    expiresAt: expiry(),
  };
  await db
    .insert(checks)
    .values(values)
    .onConflictDoUpdate({ target: checks.sessionId, set: values });
  return url.href;
}

export async function finishGoogleCheck(
  db: Database,
  options: GoogleOptions,
  redirectURI: string,
  owner: string,
  sid: string,
  state: string,
  code: string | undefined,
) {
  const [pending] = await db
    .delete(checks)
    .where(
      and(
        live(sid),
        isNotNull(checks.verifier),
        eq(checks.digest, hash(state)),
      ),
    )
    .returning();
  if (!pending?.verifier || !pending.nonce || !code) return null;
  const tokens = await google(options).validateAuthorizationCode({
    code,
    codeVerifier: pending.verifier,
    redirectURI,
  });
  if (!tokens.idToken) return null;
  const profile = await verifyGoogleIdToken({
    token: tokens.idToken,
    audience: options.clientId,
    nonce: pending.nonce,
  });
  if (
    !profile?.sub ||
    profile.email_verified !== true ||
    (typeof profile.auth_time === "number" &&
      profile.auth_time < Date.now() / 1000 - 300)
  )
    return null;
  const [match] = await db
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, owner),
        eq(account.providerId, "google"),
        eq(account.accountId, profile.sub),
      ),
    );
  if (!match) return null;
  return grantDeletion(db, sid);
}

export async function removeAccount(
  db: Pick<Database, "transaction">,
  owner: string,
  sid: string,
  token: string,
) {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, owner))
      .for("update");
    if (!current) return false;
    const [active] = await tx
      .select({ id: session.id })
      .from(session)
      .where(
        and(
          eq(session.id, sid),
          eq(session.userId, owner),
          gt(session.expiresAt, sql`clock_timestamp()`),
        ),
      )
      .for("update");
    if (!active) return false;
    const [grant] = await tx
      .delete(checks)
      .where(authorized(sid, token))
      .returning({ id: checks.sessionId });
    if (!grant) return false;
    await tx.delete(verification).where(eq(verification.value, owner));
    await tx.delete(user).where(eq(user.id, owner));
    return true;
  });
}
