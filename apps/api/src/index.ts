import app from "./app";
import type { WorkerBindings } from "./env";
import { runScheduledMaintenance } from "./outbox/cron";

export type { AppType } from "./app";

export default {
  fetch: (request: Request, env: WorkerBindings, ctx: ExecutionContext) =>
    app.fetch(request, env, ctx),
  scheduled: (_event: ScheduledEvent, env: WorkerBindings, ctx: ExecutionContext) => {
    ctx.waitUntil(runScheduledMaintenance(env));
  },
};
