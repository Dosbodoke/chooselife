CREATE OR REPLACE FUNCTION public.finish_anchor_photo_cleanup (
  p_object_ids uuid[]
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_count integer;
begin
  -- Only objects that are still unreferenced: a reservation committed after
  -- the sweep claimed it keeps its objects.
  update private.anchor_photo_objects o
  set state = 'deleted', updated_at = now()
  where o.id = any (coalesce(p_object_ids, '{}'::uuid[]))
    and (
      o.state = 'garbage'
      or (o.state = 'reserved' and o.expires_at < now())
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) TO "service_role";

COMMENT ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) IS 'Records that the R2 objects of the given anchor photo uploads were deleted.';

REVOKE ALL ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) TO "postgres";

REVOKE ALL ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) FROM PUBLIC, "anon", "authenticated";
