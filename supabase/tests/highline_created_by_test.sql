begin;

select * from no_plan();

-- Highline creator.
--
-- `created_by` records the profile that inserted a highline. Every client can
-- insert and update highlines, so the trigger takes the creator from the JWT
-- instead of the payload and keeps it fixed on update. Trusted roles may still
-- set it, which is how pre-existing highlines can be backfilled.

set local role postgres;

insert into auth.users (
  id,
  aud,
  role,
  email,
  email_confirmed_at,
  raw_user_meta_data,
  created_at,
  updated_at
)
select
  persona.id,
  'authenticated',
  'authenticated',
  persona.email,
  timezone('utc'::text, now()),
  jsonb_build_object('full_name', persona.display_name),
  timezone('utc'::text, now()),
  timezone('utc'::text, now())
from (
  values
    ('86000000-0000-4000-8000-000000000101'::uuid, 'highline-rigger@example.com', 'Highline Rigger'),
    ('86000000-0000-4000-8000-000000000102'::uuid, 'highline-editor@example.com', 'Highline Editor')
) as persona(id, email, display_name);

insert into public.profiles (id, name, username)
select persona.id, persona.display_name, persona.handle
from (
  values
    ('86000000-0000-4000-8000-000000000101'::uuid, 'Highline Rigger', '@highline_rigger'),
    ('86000000-0000-4000-8000-000000000102'::uuid, 'Highline Editor', '@highline_editor')
) as persona(id, display_name, handle)
on conflict (id) do update
set name = excluded.name,
    username = excluded.username;

-- ---------------------------------------------------------------------------
-- Clients cannot choose or change the creator.
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '86000000-0000-4000-8000-000000000101',
  true
);

insert into public.highline (id, name, height, length, created_by)
values (
  '86000000-0000-4000-8000-000000000201',
  'Creator Test Line',
  30,
  80,
  '86000000-0000-4000-8000-000000000102'
);

select is(
  (select created_by from public.highline where id = '86000000-0000-4000-8000-000000000201'),
  '86000000-0000-4000-8000-000000000101'::uuid,
  'inserting stamps the caller as creator, ignoring a forged created_by'
);

select set_config(
  'request.jwt.claim.sub',
  '86000000-0000-4000-8000-000000000102',
  true
);

update public.highline
set name = 'Creator Test Line Renamed',
    created_by = '86000000-0000-4000-8000-000000000102'
where id = '86000000-0000-4000-8000-000000000201';

select is(
  (select created_by from public.highline where id = '86000000-0000-4000-8000-000000000201'),
  '86000000-0000-4000-8000-000000000101'::uuid,
  'another user editing the highline cannot take over its creator'
);

set local role anon;
select set_config('request.jwt.claim.sub', '', true);

insert into public.highline (id, name, height, length, created_by)
values (
  '86000000-0000-4000-8000-000000000202',
  'Anonymous Test Line',
  20,
  50,
  '86000000-0000-4000-8000-000000000101'
);

set local role postgres;

select is(
  (select created_by from public.highline where id = '86000000-0000-4000-8000-000000000202'),
  null::uuid,
  'an anonymous highline has no creator'
);

-- ---------------------------------------------------------------------------
-- Trusted roles can backfill, and deleting the profile keeps the highline.
-- ---------------------------------------------------------------------------

update public.highline
set created_by = '86000000-0000-4000-8000-000000000102'
where id = '86000000-0000-4000-8000-000000000202';

select is(
  (select created_by from public.highline where id = '86000000-0000-4000-8000-000000000202'),
  '86000000-0000-4000-8000-000000000102'::uuid,
  'a trusted role can backfill the creator'
);

delete from public.profiles where id = '86000000-0000-4000-8000-000000000101';

select is(
  (select created_by from public.highline where id = '86000000-0000-4000-8000-000000000201'),
  null::uuid,
  'deleting the creator profile clears created_by and keeps the highline'
);

select * from finish();
rollback;
