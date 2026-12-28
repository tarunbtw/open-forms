DROP INDEX "open_forms"."accounts_user_idx";--> statement-breakpoint
DROP INDEX "open_forms"."one_google_per_user_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "account_user_unique_idx" ON "open_forms"."accounts" USING btree ("user_id");