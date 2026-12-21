CREATE OR REPLACE FUNCTION public.retire_anchor_photo_object ()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  -- A replaced or removed photo, or one whose event or highline was deleted,
  -- leaves R2 objects behind; mark them for the cleanup sweep.
  if old.object_id is not null
    and (tg_op = 'DELETE' or new.object_id is distinct from old.object_id)
  then
    update private.anchor_photo_objects
    set state = 'garbage', updated_at = now()
    where id = old.object_id
      and state = 'live';
  end if;

  return null;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."retire_anchor_photo_object"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."retire_anchor_photo_object"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."retire_anchor_photo_object"() FROM PUBLIC, "anon", "authenticated", "service_role";
