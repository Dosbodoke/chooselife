CREATE OR REPLACE FUNCTION public.set_highline_created_by()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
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
$function$;

GRANT EXECUTE ON FUNCTION "public"."set_highline_created_by"() TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."set_highline_created_by"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."set_highline_created_by"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_highline_created_by"() TO "postgres";
