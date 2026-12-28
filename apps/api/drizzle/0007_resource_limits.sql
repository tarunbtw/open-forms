CREATE TABLE "open_forms"."rate_buckets" (
	"key" text PRIMARY KEY NOT NULL,
	"hits" bigint[] NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "open_forms"."users" ADD COLUMN "usage_month" text;--> statement-breakpoint
ALTER TABLE "open_forms"."users" ADD COLUMN "monthly_submissions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "rate_expiry_idx" ON "open_forms"."rate_buckets" USING btree ("expires");--> statement-breakpoint
UPDATE open_forms.users u SET usage_month=to_char(now() AT TIME ZONE 'UTC','YYYY-MM'),
monthly_submissions=(
  SELECT count(*) FROM open_forms.forms f JOIN open_forms.submissions s ON s.form_id=f.id
  WHERE f.owner_id=u.id AND s.created_at >= date_trunc('month',now(),'UTC')
);
--> statement-breakpoint
CREATE FUNCTION open_forms.admit(keys_ text[], limits_ integer[], span_ms bigint, test_ms bigint DEFAULT NULL, peek boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  t bigint;
  n integer;
  wait_ms bigint := 0;
  bucket text;
BEGIN
  FOR bucket IN SELECT DISTINCT k FROM unnest(keys_) AS k ORDER BY k LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(bucket,0));
  END LOOP;
  t := coalesce(test_ms, floor(extract(epoch FROM clock_timestamp())*1000)::bigint);
  FOR n IN 1..cardinality(keys_) LOOP
    SELECT greatest(wait_ms, (array_agg(h ORDER BY h DESC))[limits_[n]] + span_ms - t)
    INTO wait_ms FROM open_forms.rate_buckets b, unnest(b.hits) h
    WHERE b.key=keys_[n] AND h > t-span_ms;
  END LOOP;
  IF wait_ms > 0 OR peek THEN RETURN ceil(wait_ms/1000.0)::int; END IF;
  INSERT INTO open_forms.rate_buckets AS b (key,hits,expires)
    SELECT k, ARRAY[t], t+span_ms FROM unnest(keys_) k
  ON CONFLICT (key) DO UPDATE SET
    hits=array_append(ARRAY(SELECT h FROM unnest(b.hits) h WHERE h>t-span_ms),t),
    expires=greatest(b.expires,t+span_ms);
  IF test_ms IS NULL THEN
    DELETE FROM open_forms.rate_buckets WHERE key IN (
      SELECT key FROM open_forms.rate_buckets WHERE expires<=t
      ORDER BY expires LIMIT 16 FOR UPDATE SKIP LOCKED
    );
  END IF;
  RETURN 0;
END;
$$;
