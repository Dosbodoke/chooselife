CREATE OR REPLACE FUNCTION public.reserve_anchor_photo_upload (
  p_user_id       uuid,
  p_setup_id      bigint,
  p_anchor        text,
  p_full_bytes    integer,
  p_preview_bytes integer
)
  RETURNS TABLE (
    object_id   uuid,
    full_key    text,
    preview_key text,
    expires_at  timestamp with time zone
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_setup public.rig_setup%rowtype;
  v_config jsonb;
  v_capacity bigint;
  v_daily_limit integer;
  v_recent integer;
  v_used bigint;
  v_id uuid := gen_random_uuid();
begin
  if p_user_id is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;

  if p_anchor is null or p_anchor not in ('a', 'b') then
    raise exception 'anchor_photo_invalid_anchor' using errcode = '22023';
  end if;

  if p_full_bytes is null or p_full_bytes not between 1 and 512000
    or p_preview_bytes is null or p_preview_bytes not between 1 and 51200
  then
    raise exception 'anchor_photo_too_large' using errcode = '22023';
  end if;

  select * into v_setup
  from public.rig_setup
  where id = p_setup_id
  for share;

  if not found then
    raise exception 'anchor_photo_event_not_found' using errcode = 'P0002';
  end if;

  if not (p_user_id = any (v_setup.riggers)) then
    raise exception 'anchor_photo_not_a_rigger' using errcode = '42501';
  end if;

  if not (v_setup.is_rigged or v_setup.unrigged_at is not null) then
    raise exception 'anchor_photo_event_planned' using errcode = '22023';
  end if;

  -- One reservation at a time, so concurrent uploads cannot each see the
  -- same free capacity or the same remaining daily quota.
  perform pg_advisory_xact_lock(hashtextextended('anchor_photo_capacity', 0));

  select value into v_config
  from public.app_config
  where key = 'anchor_photos';

  -- Absent configuration means nobody has measured the R2 headroom yet.
  v_capacity := coalesce((v_config ->> 'capacity_bytes')::bigint, 0);
  v_daily_limit := coalesce((v_config ->> 'daily_upload_limit')::integer, 20);

  if v_capacity <= 0 then
    raise exception 'anchor_photos_paused' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
  from private.anchor_photo_objects o
  where o.uploaded_by = p_user_id
    and o.created_at > now() - interval '24 hours';

  if v_recent >= v_daily_limit then
    raise exception 'anchor_photo_quota_exceeded' using errcode = 'P0001';
  end if;

  -- Reserved, live and not yet swept objects all occupy (or may occupy) R2.
  select coalesce(sum(o.full_bytes + o.preview_bytes), 0) into v_used
  from private.anchor_photo_objects o
  where o.state <> 'deleted';

  if v_used + p_full_bytes + p_preview_bytes > v_capacity then
    raise exception 'anchor_photos_paused' using errcode = 'P0001';
  end if;

  return query
  insert into private.anchor_photo_objects as o (
    id,
    highline_id,
    setup_id,
    anchor,
    uploaded_by,
    full_key,
    preview_key,
    full_bytes,
    preview_bytes,
    expires_at
  )
  values (
    v_id,
    v_setup.highline_id,
    v_setup.id,
    p_anchor,
    p_user_id,
    'anchor-photos/' || v_id::text || '.jpg',
    'anchor-photos/' || v_id::text || '.preview.jpg',
    p_full_bytes,
    p_preview_bytes,
    now() + interval '30 minutes'
  )
  returning o.id, o.full_key, o.preview_key, o.expires_at;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) TO "service_role";

COMMENT ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) IS 'Reserves R2 capacity and daily quota for one anchor photo upload by a listed rigger of a confirmed rig event. Called by the web server only.';

REVOKE ALL ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) TO "postgres";

REVOKE ALL ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) FROM PUBLIC, "anon", "authenticated";
