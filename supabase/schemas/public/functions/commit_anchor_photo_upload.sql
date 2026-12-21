CREATE OR REPLACE FUNCTION public.commit_anchor_photo_upload (
  p_user_id   uuid,
  p_object_id uuid,
  p_note      text DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_object private.anchor_photo_objects%rowtype;
  v_setup public.rig_setup%rowtype;
  v_note text := nullif(btrim(p_note), '');
  v_previous uuid;
begin
  if p_user_id is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;

  select * into v_object
  from private.anchor_photo_objects
  where id = p_object_id
  for update;

  if not found or v_object.uploaded_by is distinct from p_user_id then
    raise exception 'anchor_photo_upload_not_found' using errcode = 'P0002';
  end if;

  -- A retry after a lost response: the photo is already published.
  if v_object.state = 'live' then
    return null;
  end if;

  if v_object.state <> 'reserved' or v_object.expires_at <= now() then
    raise exception 'anchor_photo_upload_expired' using errcode = 'P0001';
  end if;

  if v_note is not null and char_length(v_note) > 280 then
    raise exception 'anchor_photo_note_too_long' using errcode = '22023';
  end if;

  -- Serializes writers of this event's photos, so a replaced object is
  -- always the one actually displaced.
  select * into v_setup
  from public.rig_setup
  where id = v_object.setup_id
  for update;

  if not found then
    raise exception 'anchor_photo_event_not_found' using errcode = 'P0002';
  end if;

  if not (p_user_id = any (v_setup.riggers)) then
    raise exception 'anchor_photo_not_a_rigger' using errcode = '42501';
  end if;

  if not (v_setup.is_rigged or v_setup.unrigged_at is not null) then
    raise exception 'anchor_photo_event_planned' using errcode = '22023';
  end if;

  select p.object_id into v_previous
  from public.rig_setup_anchor_photo p
  where p.setup_id = v_setup.id
    and p.anchor = v_object.anchor;

  update private.anchor_photo_objects
  set state = 'live', updated_at = now()
  where id = v_object.id;

  -- Replacing fires retire_anchor_photo_object, which marks the previous
  -- object for cleanup.
  insert into public.rig_setup_anchor_photo (
    setup_id,
    highline_id,
    anchor,
    object_id,
    note,
    contributed_by,
    updated_at
  )
  values (
    v_setup.id,
    v_setup.highline_id,
    v_object.anchor,
    v_object.id,
    v_note,
    p_user_id,
    now()
  )
  on conflict (setup_id, anchor) do update
  set
    object_id = excluded.object_id,
    note = excluded.note,
    contributed_by = excluded.contributed_by,
    updated_at = excluded.updated_at;

  return v_previous;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) TO "service_role";

COMMENT ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) IS 'Publishes a reserved anchor photo once the web server has verified its R2 objects. Returns the replaced object id, if any.';

REVOKE ALL ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) TO "postgres";

REVOKE ALL ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) FROM PUBLIC, "anon", "authenticated";
