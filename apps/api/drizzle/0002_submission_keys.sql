ALTER TABLE "open_forms"."submissions" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "open_forms"."submissions" ADD COLUMN "request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "submission_key_idx" ON "open_forms"."submissions" USING btree ("form_id","idempotency_key");