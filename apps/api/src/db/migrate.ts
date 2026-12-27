import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "./client";
const { db, pool } = connect();
try {
  await migrate(db, {
    migrationsFolder: "./drizzle",
    migrationsSchema: "open_forms_meta",
  });
  console.log("open-forms migrations applied");
} catch (error) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  console.error(
    "Migration failed",
    (cause as { code?: string }).code ?? "check PostgreSQL configuration",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
