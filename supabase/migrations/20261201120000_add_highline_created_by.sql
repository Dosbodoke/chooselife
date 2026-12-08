-- Record which profile created each highline. Existing highlines and those
-- inserted anonymously keep a NULL creator. Highline updates are open to every
-- user, so a trigger owns the value instead of trusting the client.
ALTER TABLE "public"."highline" ADD COLUMN "created_by" "uuid";

ALTER TABLE "public"."highline"
    ADD CONSTRAINT "highline_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;

CREATE INDEX "highline_created_by_idx" ON "public"."highline" USING "btree" ("created_by");

COMMENT ON COLUMN "public"."highline"."created_by" IS 'Profile that created the highline; set from auth.uid() on insert and immutable for clients. NULL for anonymous or pre-existing highlines';

CREATE OR REPLACE FUNCTION "public"."set_highline_created_by"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Client roles can neither claim another user's highline nor rewrite the
  -- creator; trusted roles may still set it, e.g. to backfill old rows.
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'UPDATE' THEN
      NEW.created_by := OLD.created_by;
    ELSE
      NEW.created_by := auth.uid();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION "public"."set_highline_created_by"() OWNER TO "postgres";

CREATE TRIGGER "set_highline_created_by"
    BEFORE INSERT OR UPDATE ON "public"."highline"
    FOR EACH ROW EXECUTE FUNCTION "public"."set_highline_created_by"();
