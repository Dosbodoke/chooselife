CREATE OR REPLACE FUNCTION public.remove_anchor_photo (
  p_user_id  uuid,
  p_setup_id bigint,
  p_anchor   text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_setup public.rig_setup%rowtype;
  v_removed uuid;
begin
  if p_user_id is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;

  if p_anchor is null or p_anchor not in ('a', 'b') then
    raise exception 'anchor_photo_invalid_anchor' using errcode = '22023';
  end if;

  select * into v_setup
  from public.rig_setup
  where id = p_setup_id
  for update;

  if not found then
    raise exception 'anchor_photo_event_not_found' using errcode = 'P0002';
  end if;

  if not (p_user_id = any (v_setup.riggers)) then
    raise exception 'anchor_photo_not_a_rigger' using errcode = '42501';
  end if;

  -- The slot stays, empty, so this event no longer falls back to an older
  -- photo. Other events keep theirs.
  update public.rig_setup_anchor_photo p
  set
    object_id = null,
    note = null,
    contributed_by = p_user_id,
    updated_at = now()
  from public.rig_setup_anchor_photo previous
  where p.id = previous.id
    and p.setup_id = v_setup.id
    and p.anchor = p_anchor
    and p.object_id is not null
  returning previous.object_id into v_removed;

  return v_removed;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) TO "service_role";

COMMENT ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) IS 'Removes an anchor photo from one rig event for a listed rigger. Returns the removed object id, or NULL when the slot had no photo.';

REVOKE ALL ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) TO "postgres";

REVOKE ALL ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) FROM PUBLIC, "anon", "authenticated";
