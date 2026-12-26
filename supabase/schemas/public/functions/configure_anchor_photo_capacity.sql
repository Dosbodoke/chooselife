CREATE OR REPLACE FUNCTION public.configure_anchor_photo_capacity (
  p_measured_account_bytes bigint,
  p_daily_upload_limit     integer DEFAULT 20
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  -- R2 Standard free allowance and the margin kept for everything else in the
  -- account, in decimal bytes (smaller than binary GiB, so conservative).
  c_free_bytes constant bigint := 10000000000;
  c_reserve_bytes constant bigint := 2000000000;
  c_feature_max_bytes constant bigint := 2000000000;
  v_capacity bigint;
  v_value jsonb;
begin
  if p_measured_account_bytes is null or p_measured_account_bytes < 0 then
    raise exception 'Measure the account-wide R2 storage first.'
      using errcode = '22023';
  end if;

  if p_daily_upload_limit is null or p_daily_upload_limit not between 0 and 1000 then
    raise exception 'The daily upload limit must be between 0 and 1000.'
      using errcode = '22023';
  end if;

  -- The measurement already includes this feature's own objects, which stay
  -- inside the cap: subtract them so they are not counted twice.
  v_capacity := greatest(
    0,
    least(
      c_feature_max_bytes,
      c_free_bytes - c_reserve_bytes - p_measured_account_bytes
        + (
          select coalesce(sum(o.full_bytes + o.preview_bytes), 0)
          from private.anchor_photo_objects o
          where o.state <> 'deleted'
        )
    )
  );

  v_value := jsonb_build_object(
    'capacity_bytes', v_capacity,
    'daily_upload_limit', p_daily_upload_limit,
    'measured_account_bytes', p_measured_account_bytes,
    'measured_at', now()
  );

  insert into public.app_config (key, value)
  values ('anchor_photos', v_value)
  on conflict (key) do update set value = excluded.value;

  return v_value;
end;
$function$;

COMMENT ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) IS 'Operator-only: sets the anchor photo storage cap from a fresh account-wide R2 storage measurement. A cap of 0 pauses uploads.';

REVOKE ALL ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) TO "postgres";

REVOKE ALL ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) FROM PUBLIC, "anon", "authenticated", "service_role";
