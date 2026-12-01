CREATE OR REPLACE FUNCTION public.protect_rig_setup_membership ()
  RETURNS trigger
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

REVOKE ALL ON FUNCTION "public"."protect_rig_setup_membership"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."protect_rig_setup_membership"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."protect_rig_setup_membership"() FROM PUBLIC, "anon", "authenticated", "service_role";
