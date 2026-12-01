CREATE OR REPLACE FUNCTION public.claim_anchor_photo_cleanup (
  p_limit integer DEFAULT 100
)
  RETURNS TABLE (
    object_id   uuid,
    full_key    text,
    preview_key text
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  -- Garbage, plus reservations nobody committed in time. Deleting a key that
  -- was never uploaded is harmless, so abandoned uploads need no probing.
  -- Rows stay claimable until finish_anchor_photo_cleanup confirms them, so a
  -- failed deletion is simply retried by the next sweep.
  return query
  update private.anchor_photo_objects o
  set cleanup_attempts = o.cleanup_attempts + 1, updated_at = now()
  where o.id in (
    select c.id
    from private.anchor_photo_objects c
    where c.state = 'garbage'
      or (c.state = 'reserved' and c.expires_at < now())
    order by c.updated_at
    limit greatest(1, least(coalesce(p_limit, 100), 500))
    for update skip locked
  )
  returning o.id, o.full_key, o.preview_key;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) TO "service_role";

COMMENT ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) IS 'Lists anchor photo objects awaiting deletion from R2. Called by the web server cleanup sweep.';

REVOKE ALL ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) TO "postgres";

REVOKE ALL ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) FROM PUBLIC, "anon", "authenticated";
