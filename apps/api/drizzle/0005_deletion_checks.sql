CREATE TABLE "open_forms"."deletion_checks" (
	"session_id" text PRIMARY KEY NOT NULL,
	"digest" text NOT NULL,
	"verifier" text,
	"nonce" text,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "open_forms"."forms" DROP CONSTRAINT "forms_owner_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "open_forms"."deletion_checks" ADD CONSTRAINT "deletion_checks_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "open_forms"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_forms"."forms" ADD CONSTRAINT "forms_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "open_forms"."users"("id") ON DELETE cascade ON UPDATE no action;