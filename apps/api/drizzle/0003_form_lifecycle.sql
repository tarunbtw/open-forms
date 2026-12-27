CREATE TYPE "open_forms"."form_status" AS ENUM('active', 'paused', 'archived');--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD COLUMN "status" "open_forms"."form_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD COLUMN "endpoint_rotated_at" timestamp with time zone;