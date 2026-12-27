CREATE SCHEMA "open_forms";
--> statement-breakpoint
CREATE TABLE "open_forms"."forms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"public_id" text NOT NULL,
	"name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "forms_public_id_unique" UNIQUE("public_id")
);
--> statement-breakpoint
CREATE TABLE "open_forms"."owners" (
	"id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "open_forms"."submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"form_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "open_forms"."schema_versions" (
	"form_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"fields" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schema_versions_form_id_version_pk" PRIMARY KEY("form_id","version")
);
--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD CONSTRAINT "forms_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "open_forms"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_forms"."submissions" ADD CONSTRAINT "submissions_form_id_version_schema_versions_form_id_version_fk" FOREIGN KEY ("form_id","version") REFERENCES "open_forms"."schema_versions"("form_id","version") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_forms"."schema_versions" ADD CONSTRAINT "schema_versions_form_id_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "open_forms"."forms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "forms_owner_idx" ON "open_forms"."forms" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "inbox_idx" ON "open_forms"."submissions" USING btree ("form_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD CONSTRAINT "active_schema_fk"
FOREIGN KEY ("id","version") REFERENCES "open_forms"."schema_versions" ("form_id","version")
DEFERRABLE INITIALLY DEFERRED;
