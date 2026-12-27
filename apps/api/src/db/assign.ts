import { and, eq, isNull } from "drizzle-orm";
import { connect } from "./client";
import { forms, user } from "./schema";
const [, , publicId, userId] = process.argv;
if (!publicId || !userId)
  throw Error("Usage: npm run forms:assign -- <public-form-id> <user-id>");
const { db, pool } = connect();
try {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, userId));
  if (!owner) throw Error("Unknown user ID");
  const [assigned] = await db
    .update(forms)
    .set({ ownerId: owner.id })
    .where(and(eq(forms.publicId, publicId), isNull(forms.ownerId)))
    .returning({ id: forms.publicId });
  if (!assigned) throw Error("No unassigned form with that public ID");
  console.log("Assigned", assigned.id, "to", owner.id);
} finally {
  await pool.end();
}
