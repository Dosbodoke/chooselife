begin;

select * from no_plan();

-- Anchor reference photos.
--
-- Listed riggers of a confirmed rig event may publish one photo per anchor.
-- Publishing goes through the web server, which holds the service role and
-- checks the uploaded R2 objects, so clients can neither write the metadata
-- nor call the upload functions. Rig membership decides who may publish, so
-- clients may no longer rewrite riggers or move an event to another highline,
-- while anyone signed in may still plan, confirm, reschedule and unrig.
-- Every uploaded object stays in a ledger until the cleanup sweep deletes it,
-- whatever happens to the metadata.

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
    ('87000000-0000-4000-8000-000000000101'::uuid, 'anchor-rigger@example.com', 'Anchor Rigger'),
    ('87000000-0000-4000-8000-000000000102'::uuid, 'anchor-teammate@example.com', 'Anchor Teammate'),
    ('87000000-0000-4000-8000-000000000103'::uuid, 'anchor-stranger@example.com', 'Anchor Stranger')
) as persona(id, email, display_name);

insert into public.highline (id, name, height, length)
values
  ('87000000-0000-4000-8000-000000000201', 'Anchor Test Line', 40, 120),
  ('87000000-0000-4000-8000-000000000202', 'Other Anchor Line', 30, 80);

-- Historical events predate the trigger's insert rule; the owner may still
-- write any membership, including two riggers.
insert into public.rig_setup (id, highline_id, riggers, rig_date, unrigged_at, is_rigged)
overriding system value
values
  (8701, '87000000-0000-4000-8000-000000000201',
    array['87000000-0000-4000-8000-000000000101', '87000000-0000-4000-8000-000000000102']::uuid[],
    now() - interval '60 days', now() - interval '50 days', false),
  (8702, '87000000-0000-4000-8000-000000000201',
    array['87000000-0000-4000-8000-000000000101']::uuid[],
    now() - interval '10 days', null, true),
  (8703, '87000000-0000-4000-8000-000000000201',
    array['87000000-0000-4000-8000-000000000101']::uuid[],
    now() + interval '5 days', null, false),
  (8704, '87000000-0000-4000-8000-000000000202',
    array['87000000-0000-4000-8000-000000000103']::uuid[],
    now() - interval '3 days', null, true);

create temporary table reservations (label text primary key, object_id uuid, full_key text);
grant all on reservations to service_role;

-- ---------------------------------------------------------------------------
-- Rig membership is fixed for clients; dates and status stay collaborative.
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '87000000-0000-4000-8000-000000000103', true);

select lives_ok(
  $$insert into public.rig_setup (highline_id, riggers, rig_date, is_rigged)
    values ('87000000-0000-4000-8000-000000000202',
      array['87000000-0000-4000-8000-000000000103']::uuid[], now(), true)$$,
  'a new event lists its creator as rigger'
);

select throws_ok(
  $$insert into public.rig_setup (highline_id, riggers, rig_date, is_rigged)
    values ('87000000-0000-4000-8000-000000000201',
      array['87000000-0000-4000-8000-000000000101']::uuid[], now(), true)$$,
  '42501',
  'A new rig event lists exactly its creator as rigger.',
  'a new event cannot name someone else as rigger'
);

select throws_ok(
  $$insert into public.rig_setup (highline_id, riggers, rig_date, is_rigged)
    values ('87000000-0000-4000-8000-000000000201', '{}'::uuid[], now(), true)$$,
  '42501',
  'A new rig event lists exactly its creator as rigger.',
  'a new event cannot leave its riggers empty'
);

select lives_ok(
  $$update public.rig_setup
    set rig_date = now() + interval '6 days', is_rigged = false
    where id = 8703$$,
  'anyone signed in can still reschedule a planned event'
);

select throws_ok(
  $$update public.rig_setup
    set riggers = array['87000000-0000-4000-8000-000000000103']::uuid[]
    where id = 8702$$,
  '42501',
  'The riggers of a rig event cannot be changed.',
  'a stranger cannot enroll as a rigger of an event'
);

select throws_ok(
  $$update public.rig_setup
    set riggers = riggers || '87000000-0000-4000-8000-000000000103'::uuid
    where id = 8702$$,
  '42501',
  'The riggers of a rig event cannot be changed.',
  'a stranger cannot add themselves next to the riggers'
);

select throws_ok(
  $$update public.rig_setup
    set highline_id = '87000000-0000-4000-8000-000000000202'
    where id = 8702$$,
  '42501',
  'A rig event cannot move to another highline.',
  'an event cannot move to another highline'
);

-- ---------------------------------------------------------------------------
-- Clients read metadata but cannot write it or reach the upload functions.
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.rig_setup_anchor_photo (setup_id, highline_id, anchor)
    values (8702, '87000000-0000-4000-8000-000000000201', 'a')$$,
  '42501',
  'permission denied for table rig_setup_anchor_photo',
  'clients cannot write anchor photo metadata'
);

select throws_ok(
  $$select * from private.anchor_photo_objects$$,
  '42501',
  null,
  'clients cannot read the object ledger'
);

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000103', 8704, 'a', 1000, 100)$$,
  '42501',
  'permission denied for function reserve_anchor_photo_upload',
  'clients cannot reserve uploads without the server'
);

select throws_ok(
  $$select public.commit_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000103', gen_random_uuid(), null)$$,
  '42501',
  'permission denied for function commit_anchor_photo_upload',
  'clients cannot publish unverified objects'
);

select throws_ok(
  $$select public.remove_anchor_photo(
    '87000000-0000-4000-8000-000000000103', 8704, 'a')$$,
  '42501',
  'permission denied for function remove_anchor_photo',
  'clients cannot remove photos without the server'
);

select throws_ok(
  $$select public.configure_anchor_photo_capacity(0)$$,
  '42501',
  'permission denied for function configure_anchor_photo_capacity',
  'clients cannot raise the storage cap'
);

-- ---------------------------------------------------------------------------
-- Reservations: paused until the operator measures R2 headroom.
-- ---------------------------------------------------------------------------

set local role service_role;

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101', 8702, 'a', 400000, 40000)$$,
  'P0001',
  'anchor_photos_paused',
  'uploads stay paused until capacity is configured'
);

select throws_ok(
  $$select public.configure_anchor_photo_capacity(0)$$,
  '42501',
  'permission denied for function configure_anchor_photo_capacity',
  'the server cannot raise the storage cap either'
);

set local role postgres;

select is(
  (public.configure_anchor_photo_capacity(9000000000) ->> 'capacity_bytes')::bigint,
  0::bigint,
  'less than the 2 GB reserve left in the free tier leaves uploads paused'
);

select is(
  (public.configure_anchor_photo_capacity(7000000000) ->> 'capacity_bytes')::bigint,
  1000000000::bigint,
  'the cap is the free headroom above the 2 GB reserve'
);

select is(
  (public.configure_anchor_photo_capacity(1000000, 1) ->> 'capacity_bytes')::bigint,
  2000000000::bigint,
  'the cap never exceeds 2 GB'
);

select throws_ok(
  $$select public.configure_anchor_photo_capacity(null)$$,
  '22023',
  'Measure the account-wide R2 storage first.',
  'an unknown measurement cannot enable uploads'
);

set local role service_role;

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000103', 8702, 'a', 400000, 40000)$$,
  '42501',
  'anchor_photo_not_a_rigger',
  'only listed riggers can upload'
);

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101', 8703, 'a', 400000, 40000)$$,
  '22023',
  'anchor_photo_event_planned',
  'planned events take no photos'
);

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101', 8702, 'a', 512001, 40000)$$,
  '22023',
  'anchor_photo_too_large',
  'full images over 500 KB are refused'
);

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101', 8702, 'a', 400000, 51201)$$,
  '22023',
  'anchor_photo_too_large',
  'previews over 50 KB are refused'
);

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101', 8702, 'c', 400000, 40000)$$,
  '22023',
  'anchor_photo_invalid_anchor',
  'only anchors A and B exist'
);

insert into reservations
select 'b-recent', object_id, full_key
from public.reserve_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000101', 8702, 'b', 400000, 40000);

insert into reservations
select 'a-historical', object_id, full_key
from public.reserve_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000102', 8701, 'a', 300000, 30000);

select is(
  (select full_key from reservations where label = 'b-recent'),
  'anchor-photos/' || (select object_id from reservations where label = 'b-recent') || '.jpg',
  'objects live under the dedicated anchor-photos prefix'
);

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101', 8702, 'a', 400000, 40000)$$,
  'P0001',
  'anchor_photo_quota_exceeded',
  'the daily upload limit counts every reservation of the account'
);

select lives_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000103', 8704, 'a', 400000, 40000)$$,
  'other accounts keep their own quota'
);

set local role postgres;
-- 1.21 MB is reserved so far, so the next 440 KB upload would not fit.
select public.configure_anchor_photo_capacity(1000000, 20);
update public.app_config
set value = jsonb_set(value, '{capacity_bytes}', to_jsonb(1300000))
where key = 'anchor_photos';
set local role service_role;

select throws_ok(
  $$select * from public.reserve_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000102', 8701, 'b', 400000, 40000)$$,
  'P0001',
  'anchor_photos_paused',
  'pending reservations hold capacity until they are committed or swept'
);

set local role postgres;
select public.configure_anchor_photo_capacity(1000000, 20);
set local role service_role;

-- ---------------------------------------------------------------------------
-- Publishing, replacing and removing.
-- ---------------------------------------------------------------------------

select throws_ok(
  format(
    $$select public.commit_anchor_photo_upload(%L, %L, null)$$,
    '87000000-0000-4000-8000-000000000102',
    (select object_id from reservations where label = 'b-recent')
  ),
  'P0002',
  'anchor_photo_upload_not_found',
  'only the uploader can publish their reservation'
);

select is(
  public.commit_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101',
    (select object_id from reservations where label = 'b-recent'),
    '  Two bolts, right one rusty  '
  ),
  null,
  'publishing into an empty slot replaces nothing'
);

select is(
  public.commit_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101',
    (select object_id from reservations where label = 'b-recent'),
    null
  ),
  null,
  'retrying a commit whose response was lost succeeds without changes'
);

select results_eq(
  $$select anchor, note, contributed_by, highline_id
    from public.rig_setup_anchor_photo where setup_id = 8702$$,
  $$values ('b'::text, 'Two bolts, right one rusty'::text,
    '87000000-0000-4000-8000-000000000101'::uuid,
    '87000000-0000-4000-8000-000000000201'::uuid)$$,
  'the photo is attributed to its contributor and only fills anchor B'
);

select public.commit_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000102',
  (select object_id from reservations where label = 'a-historical'),
  null
);

insert into reservations
select 'b-replacement', object_id, full_key
from public.reserve_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000101', 8702, 'b', 410000, 41000);

select is(
  public.commit_anchor_photo_upload(
    '87000000-0000-4000-8000-000000000101',
    (select object_id from reservations where label = 'b-replacement'),
    null
  ),
  (select object_id from reservations where label = 'b-recent'),
  'replacing returns the superseded object for immediate deletion'
);

set local role postgres;

select results_eq(
  $$select r.label, o.state
    from reservations r
    join private.anchor_photo_objects o on o.id = r.object_id
    order by r.label$$,
  $$values
    ('a-historical'::text, 'live'::text),
    ('b-recent'::text, 'garbage'::text),
    ('b-replacement'::text, 'live'::text)$$,
  'the superseded object awaits cleanup; other events keep their photos'
);

set local role service_role;

select throws_ok(
  $$select public.remove_anchor_photo(
    '87000000-0000-4000-8000-000000000103', 8702, 'b')$$,
  '42501',
  'anchor_photo_not_a_rigger',
  'strangers cannot remove photos'
);

select is(
  public.remove_anchor_photo('87000000-0000-4000-8000-000000000101', 8702, 'b'),
  (select object_id from reservations where label = 'b-replacement'),
  'removing returns the object to delete'
);

select is(
  public.remove_anchor_photo('87000000-0000-4000-8000-000000000101', 8702, 'b'),
  null,
  'removing an empty slot changes nothing'
);

select results_eq(
  $$select setup_id, anchor, object_id is null
    from public.rig_setup_anchor_photo order by setup_id, anchor$$,
  $$values (8701::bigint, 'a'::text, false), (8702::bigint, 'b'::text, true)$$,
  'removal leaves an empty slot that suppresses fallback only for that event'
);

-- ---------------------------------------------------------------------------
-- Notes.
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claim.sub', '87000000-0000-4000-8000-000000000101', true);

select is(
  public.set_anchor_photo_note(8701, 'a', ' Chain anchor, check the shackle '),
  'Chain anchor, check the shackle',
  'any listed rigger may edit the note, not just the contributor'
);

select throws_ok(
  $$select public.set_anchor_photo_note(8702, 'b', 'note')$$,
  'P0002',
  'anchor_photo_not_found',
  'a removed photo has no note'
);

select set_config('request.jwt.claim.sub', '87000000-0000-4000-8000-000000000103', true);

select throws_ok(
  $$select public.set_anchor_photo_note(8701, 'a', 'vandalism')$$,
  '42501',
  'anchor_photo_not_a_rigger',
  'strangers cannot edit notes'
);

select results_eq(
  $$select anchor, note from public.rig_setup_anchor_photo where object_id is not null$$,
  $$values ('a'::text, 'Chain anchor, check the shackle'::text)$$,
  'anyone can read anchor photos'
);

-- ---------------------------------------------------------------------------
-- Deleting events and highlines keeps the cleanup record.
-- ---------------------------------------------------------------------------

set local role postgres;

delete from public.rig_setup where id = 8701;

select is(
  (select state from private.anchor_photo_objects
    where id = (select object_id from reservations where label = 'a-historical')),
  'garbage',
  'a deleted event leaves its objects for cleanup'
);

insert into reservations
select 'other-line', o.id, o.full_key
from private.anchor_photo_objects o
where o.setup_id = 8704;

set local role service_role;
select public.commit_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000103',
  (select object_id from reservations where label = 'other-line'),
  null
);
set local role postgres;

delete from public.highline where id = '87000000-0000-4000-8000-000000000202';

select is(
  (select state from private.anchor_photo_objects
    where id = (select object_id from reservations where label = 'other-line')),
  'garbage',
  'a deleted highline leaves its objects for cleanup'
);

-- ---------------------------------------------------------------------------
-- Cleanup sweep.
-- ---------------------------------------------------------------------------

insert into reservations
select 'abandoned', object_id, full_key
from public.reserve_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000101', 8702, 'a', 1000, 100);

insert into reservations
select 'in-flight', object_id, full_key
from public.reserve_anchor_photo_upload(
  '87000000-0000-4000-8000-000000000101', 8702, 'a', 1000, 100);

update private.anchor_photo_objects
set expires_at = now() - interval '1 minute'
where id = (select object_id from reservations where label = 'abandoned');

set local role service_role;

select throws_ok(
  format(
    $$select public.commit_anchor_photo_upload(%L, %L, null)$$,
    '87000000-0000-4000-8000-000000000101',
    (select object_id from reservations where label = 'abandoned')
  ),
  'P0001',
  'anchor_photo_upload_expired',
  'an abandoned reservation can no longer be published'
);

create temporary table claimed on commit drop as
select * from public.claim_anchor_photo_cleanup(100);

select set_eq(
  $$select object_id from claimed$$,
  $$select object_id from reservations
    where label in ('a-historical', 'b-recent', 'b-replacement', 'other-line', 'abandoned')$$,
  'the sweep collects replaced, removed, cascaded and abandoned objects, never live or in-flight ones'
);

select is(
  public.finish_anchor_photo_cleanup(array(select object_id from claimed)),
  5,
  'deleted objects are recorded'
);

select is(
  (select count(*)::integer from public.claim_anchor_photo_cleanup(100)),
  0,
  'nothing is left to sweep'
);

select is(
  public.finish_anchor_photo_cleanup(
    array[(select object_id from reservations where label = 'in-flight')]
  ),
  0,
  'an unexpired reservation is never marked deleted'
);

select * from finish();

rollback;
