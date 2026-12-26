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

GRANT EXECUTE ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) TO "authenticated";

COMMENT ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) IS 'Edits the note of an anchor photo; only listed riggers of its rig event may.';

REVOKE ALL ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) TO "postgres";

REVOKE ALL ON FUNCTION "public"."set_anchor_photo_note"(bigint, text, text) FROM PUBLIC, "anon", "service_role";
