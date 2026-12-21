SET local check_function_bodies = off;

CREATE TABLE "private"."anchor_photo_objects" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "highline_id"      uuid                     NOT NULL,
  "setup_id"         bigint                   NOT NULL,
  "anchor"           text                     NOT NULL,
  "uploaded_by"      uuid,
  "full_key"         text                     NOT NULL,
  "preview_key"      text                     NOT NULL,
  "full_bytes"       integer                  NOT NULL,
  "preview_bytes"    integer                  NOT NULL,
  "state"            text                     NOT NULL DEFAULT 'reserved'::text,
  "created_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at"       timestamp with time zone NOT NULL,
  "updated_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "cleanup_attempts" integer                  NOT NULL DEFAULT 0,
  CONSTRAINT "anchor_photo_objects_anchor_check" CHECK ((anchor = ANY (ARRAY['a'::text, 'b'::text]))),
  CONSTRAINT "anchor_photo_objects_full_bytes_check" CHECK (((full_bytes > 0) AND (full_bytes <= 512000))),
  CONSTRAINT "anchor_photo_objects_full_key_key" UNIQUE (full_key),
  CONSTRAINT "anchor_photo_objects_pkey" PRIMARY KEY (id),
  CONSTRAINT "anchor_photo_objects_preview_bytes_check" CHECK (((preview_bytes > 0) AND (preview_bytes <= 51200))),
  CONSTRAINT "anchor_photo_objects_preview_key_key" UNIQUE (preview_key),
  CONSTRAINT "anchor_photo_objects_state_check" CHECK ((state = ANY (ARRAY['reserved'::text, 'live'::text, 'garbage'::text, 'deleted'::text])))
);

ALTER TABLE "private"."anchor_photo_objects"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."rig_setup_anchor_photo" (
  "id"             bigint                   GENERATED ALWAYS AS IDENTITY NOT NULL,
  "setup_id"       bigint                   NOT NULL,
  "highline_id"    uuid                     NOT NULL,
  "anchor"         text                     NOT NULL,
  "object_id"      uuid,
  "note"           text,
  "contributed_by" uuid,
  "updated_at"     timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "rig_setup_anchor_photo_anchor_check" CHECK ((anchor = ANY (ARRAY['a'::text, 'b'::text]))),
  CONSTRAINT "rig_setup_anchor_photo_note_check" CHECK (((note IS NULL) OR ((object_id IS NOT NULL) AND (char_length(note) >= 1) AND (char_length(note) <= 280)))),
  CONSTRAINT "rig_setup_anchor_photo_pkey" PRIMARY KEY (id),
  CONSTRAINT "rig_setup_anchor_photo_setup_id_anchor_key" UNIQUE (setup_id, anchor)
);

ALTER TABLE "public"."rig_setup_anchor_photo"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "anon";

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "authenticated";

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

REVOKE ALL ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) FROM PUBLIC, "anon", "authenticated";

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

REVOKE ALL ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) FROM PUBLIC, "anon", "authenticated";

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

REVOKE ALL ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) FROM PUBLIC, "anon", "authenticated", "service_role";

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

REVOKE ALL ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.protect_rig_setup_membership()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  -- Anyone signed in may still plan, confirm, reschedule and unrig an event.
  -- Who rigged it, and which highline it belongs to, decide who may publish
  -- anchor photos on it, so clients cannot rewrite either.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.riggers is distinct from array[(select auth.uid())] then
      raise exception 'A new rig event lists exactly its creator as rigger.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.highline_id is distinct from old.highline_id then
    raise exception 'A rig event cannot move to another highline.'
      using errcode = '42501';
  end if;

  if new.riggers is distinct from old.riggers then
    raise exception 'The riggers of a rig event cannot be changed.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."protect_rig_setup_membership"() FROM PUBLIC, "anon", "authenticated", "service_role";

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

REVOKE ALL ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) FROM PUBLIC, "anon", "authenticated";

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

REVOKE ALL ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.retire_anchor_photo_object()
  RETURNS TRIGGER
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

REVOKE ALL ON FUNCTION "public"."retire_anchor_photo_object"() FROM PUBLIC, "anon", "authenticated", "service_role";

CREATE OR REPLACE FUNCTION public.set_anchor_photo_note (
  p_setup_id bigint,
  p_anchor   text,
  p_note     text
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_note text := nullif(btrim(p_note), '');
  v_riggers uuid[];
begin
  if v_actor is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;

  if v_note is not null and char_length(v_note) > 280 then
    raise exception 'anchor_photo_note_too_long' using errcode = '22023';
  end if;

  select s.riggers into v_riggers
  from public.rig_setup s
  where s.id = p_setup_id;

  if not found then
    raise exception 'anchor_photo_event_not_found' using errcode = 'P0002';
  end if;

  if not (v_actor = any (v_riggers)) then
    raise exception 'anchor_photo_not_a_rigger' using errcode = '42501';
  end if;

  update public.rig_setup_anchor_photo
  set note = v_note, updated_at = now()
  where setup_id = p_setup_id
    and anchor = p_anchor
    and object_id is not null;

  if not found then
    raise exception 'anchor_photo_not_found' using errcode = 'P0002';
  end if;

  return v_note;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) FROM PUBLIC, "anon", "service_role";

ALTER TABLE "private"."anchor_photo_objects"
  ADD CONSTRAINT "anchor_photo_objects_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."rig_setup_anchor_photo"
  ADD CONSTRAINT "rig_setup_anchor_photo_contributed_by_fkey" FOREIGN KEY (contributed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."rig_setup_anchor_photo"
  ADD CONSTRAINT "rig_setup_anchor_photo_highline_id_fkey" FOREIGN KEY (highline_id) REFERENCES public.highline(id) ON DELETE CASCADE;

ALTER TABLE "public"."rig_setup_anchor_photo"
  ADD CONSTRAINT "rig_setup_anchor_photo_object_id_fkey" FOREIGN KEY (object_id) REFERENCES private.anchor_photo_objects(id);

ALTER TABLE "public"."rig_setup_anchor_photo"
  ADD CONSTRAINT "rig_setup_anchor_photo_setup_id_fkey" FOREIGN KEY (setup_id) REFERENCES public.rig_setup(id) ON DELETE CASCADE;

CREATE INDEX anchor_photo_objects_pending_cleanup_idx ON private.anchor_photo_objects USING btree (state, expires_at)
  WHERE (state = ANY (ARRAY['reserved'::text, 'garbage'::text]));

CREATE INDEX anchor_photo_objects_uploaded_by_created_at_idx ON private.anchor_photo_objects USING btree (uploaded_by, created_at);

CREATE INDEX rig_setup_anchor_photo_contributed_by_idx ON public.rig_setup_anchor_photo USING btree (contributed_by);

CREATE INDEX rig_setup_anchor_photo_highline_id_idx ON public.rig_setup_anchor_photo USING btree (highline_id);

CREATE INDEX rig_setup_anchor_photo_object_id_idx ON public.rig_setup_anchor_photo USING btree (object_id);

CREATE TRIGGER protect_rig_setup_membership
  BEFORE INSERT OR UPDATE ON public.rig_setup
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_rig_setup_membership();

CREATE TRIGGER retire_anchor_photo_object
  AFTER DELETE OR UPDATE OF object_id ON public.rig_setup_anchor_photo
  FOR EACH ROW
  EXECUTE FUNCTION public.retire_anchor_photo_object();

CREATE POLICY "Anyone can read rig_setup_anchor_photo" ON "public"."rig_setup_anchor_photo"
  FOR SELECT
  TO "anon", "authenticated"
  USING (true);

COMMENT ON COLUMN "public"."rig_setup_anchor_photo"."object_id" IS 'R2 objects anchor-photos/<object_id>.jpg and anchor-photos/<object_id>.preview.jpg; NULL when the riggers removed the photo from this event';

COMMENT ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) IS 'Lists anchor photo objects awaiting deletion from R2. Called by the web server cleanup sweep.';

COMMENT ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) IS 'Publishes a reserved anchor photo once the web server has verified its R2 objects. Returns the replaced object id, if any.';

COMMENT ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) IS 'Operator-only: sets the anchor photo storage cap from a fresh account-wide R2 storage measurement. A cap of 0 pauses uploads.';

COMMENT ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) IS 'Records that the R2 objects of the given anchor photo uploads were deleted.';

COMMENT ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) IS 'Removes an anchor photo from one rig event for a listed rigger. Returns the removed object id, or NULL when the slot had no photo.';

COMMENT ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) IS 'Reserves R2 capacity and daily quota for one anchor photo upload by a listed rigger of a confirmed rig event. Called by the web server only.';

COMMENT ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) IS 'Edits the note of an anchor photo; only listed riggers of its rig event may.';

COMMENT ON TABLE "private"."anchor_photo_objects" IS 'Cleanup and capacity ledger for anchor reference photo objects in R2. Rows are never deleted.';

COMMENT ON TABLE "public"."rig_setup_anchor_photo" IS 'Historical anchor reference photo per anchor of a confirmed rig event. Never proof of present safety.';

REVOKE ALL ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_anchor_photo_cleanup"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."commit_anchor_photo_upload"(uuid, uuid, text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."configure_anchor_photo_capacity"(bigint, integer) TO "postgres";

REVOKE ALL ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_anchor_photo_cleanup"(uuid[]) TO "service_role";

REVOKE ALL ON FUNCTION "public"."protect_rig_setup_membership"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."protect_rig_setup_membership"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."remove_anchor_photo"(uuid, bigint, text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."reserve_anchor_photo_upload"(uuid, bigint, text, integer, integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."retire_anchor_photo_object"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."retire_anchor_photo_object"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) TO "postgres";

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" TO "postgres";

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" TO "service_role";

REVOKE ALL ON TABLE "public"."rig_setup_anchor_photo" FROM "anon";

GRANT SELECT ON TABLE "public"."rig_setup_anchor_photo" TO "anon";

REVOKE ALL ON TABLE "public"."rig_setup_anchor_photo" FROM "authenticated";

GRANT SELECT ON TABLE "public"."rig_setup_anchor_photo" TO "authenticated";

REVOKE ALL ON TABLE "public"."rig_setup_anchor_photo" FROM "postgres";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rig_setup_anchor_photo" TO "postgres";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rig_setup_anchor_photo" TO "service_role";
