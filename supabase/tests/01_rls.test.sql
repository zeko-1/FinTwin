begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(97);

select has_table('public', relation::name, 'FinTwin table exists: ' || relation)
from unnest(array['profiles', 'companies', 'memberships', 'invitations', 'snapshots', 'scenarios', 'runs', 'ai_usage']) as t(relation);

select is_empty($$
  select c.relname
  from pg_catalog.pg_class as c
  join pg_catalog.pg_namespace as n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
$$, 'Every public table has RLS enabled');

select ok(not has_table_privilege(db_role, 'public.' || relation, privilege),
  format('%s has no %s grant on immutable %s', db_role, privilege, relation))
from unnest(array['anon', 'authenticated']) as roles(db_role)
cross join unnest(array['snapshots', 'runs']) as tables(relation)
cross join unnest(array['UPDATE', 'DELETE']) as grants(privilege);

-- Seed two fictional tenants as the migration role. Exercise policies below as API roles.
insert into auth.users (id, aud, role, email) values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-a@example.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'editor-a@example.invalid'),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'viewer-a@example.invalid'),
  ('10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'owner-b@example.invalid');
insert into public.profiles (user_id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000004');
insert into public.companies (id, name, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'Fixture Company A', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'Fixture Company B', '10000000-0000-4000-8000-000000000004');
insert into public.memberships (company_id, user_id, role) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'editor'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'viewer'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004', 'owner');
insert into public.invitations (company_id, role, token_hash, expires_at, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'editor', repeat('a', 64), now() + interval '7 days', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'viewer', repeat('b', 64), now() + interval '7 days', '10000000-0000-4000-8000-000000000004');
insert into public.snapshots (id, company_id, as_of_date, opening_cash, reserve, data, created_by) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '2025-03-31', 20000000, 10000000, '{}', '10000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '2025-03-31', 30000000, 10000000, '{}', '10000000-0000-4000-8000-000000000004');
insert into public.scenarios (id, company_id, snapshot_id, name, overrides, created_by) values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Decision A', '{}', '10000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Decision B', '{}', '10000000-0000-4000-8000-000000000004');
insert into public.runs (id, company_id, scenario_id, snapshot_id, engine_version, result, created_by) values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'fixture-v1', '{}', '10000000-0000-4000-8000-000000000001'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'fixture-v1', '{}', '10000000-0000-4000-8000-000000000004');
insert into public.ai_usage (user_id, count) values ('10000000-0000-4000-8000-000000000002', 1);

set local "request.jwt.claim.sub" = '';
set local "request.jwt.claims" = '{"role":"anon"}';
set local role anon;
select throws_ok(format('select * from public.%I', relation), '42501', null,
  format('Anonymous cannot read %s', relation))
from unnest(array['profiles', 'companies', 'memberships', 'invitations', 'snapshots', 'scenarios', 'runs', 'ai_usage']) as t(relation);
select throws_ok(format('insert into public.%I default values', relation), '42501', null,
  format('Anonymous cannot write %s', relation))
from unnest(array['profiles', 'companies', 'memberships', 'invitations', 'snapshots', 'scenarios', 'runs', 'ai_usage']) as t(relation);
reset role;

set local "request.jwt.claims" = '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local role authenticated;
select is(auth.uid(), '10000000-0000-4000-8000-000000000003'::uuid, 'Viewer role has the expected JWT identity');
select is((select id from public.companies), '20000000-0000-4000-8000-000000000001'::uuid, 'Viewer reads only their company');
select is((select id from public.snapshots), '30000000-0000-4000-8000-000000000001'::uuid, 'Viewer reads only their company snapshot');
select is((select id from public.scenarios), '40000000-0000-4000-8000-000000000001'::uuid, 'Viewer reads only their company scenario');
select is((select id from public.runs), '50000000-0000-4000-8000-000000000001'::uuid, 'Viewer reads only their company run');
select is((select role::text from public.memberships), 'viewer', 'Viewer reads only their own membership');
select is_empty('select 1 from public.invitations', 'Viewer reads no invitations');
select is((select user_id from public.profiles), auth.uid(), 'Viewer reads only their own profile');
select lives_ok($$update public.profiles set locale = 'en' where user_id = auth.uid()$$, 'Viewer may update their own profile locale');
select is((select locale from public.profiles), 'en', 'Own profile update persisted');
select lives_ok($$update public.profiles set locale = 'en' where user_id = '10000000-0000-4000-8000-000000000004'$$, 'Profile update does not reach a hidden row');
select throws_ok($$
  insert into public.snapshots (company_id, as_of_date, opening_cash, reserve, data)
    values ('20000000-0000-4000-8000-000000000001', '2025-04-01', 20000000, 10000000, '{}')
$$, '42501', null, 'Viewer cannot insert a snapshot');
select throws_ok($$
  insert into public.scenarios (company_id, snapshot_id, name, overrides)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Viewer decision', '{}')
$$, '42501', null, 'Viewer cannot insert a scenario');
select throws_ok($$
  insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'fixture-v1', '{}')
$$, '42501', null, 'Viewer cannot insert a run');
select lives_ok($$update public.scenarios set name = 'Viewer rename'$$, 'Viewer scenario update is filtered');
select is((select name from public.scenarios), 'Decision A', 'Viewer did not change the visible scenario');
reset role;

set local "request.jwt.claims" = '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
set local role authenticated;
select is((select role::text from public.memberships), 'editor', 'Editor reads their own membership only');
select ok(public.has_role('20000000-0000-4000-8000-000000000001', 'editor')
  and public.has_role('20000000-0000-4000-8000-000000000001', 'viewer')
  and not public.has_role('20000000-0000-4000-8000-000000000001', 'owner')
  and not public.has_role('20000000-0000-4000-8000-000000000002', 'viewer'), 'Role ordering and company scope apply together');
select throws_ok('select * from public.ai_usage', '42501', null, 'Editor cannot inspect quota table');
select throws_ok('insert into public.ai_usage default values', '42501', null, 'Editor cannot mutate quota directly');
select throws_ok($$update public.memberships set role = 'owner' where user_id = auth.uid()$$,
  '42501', null, 'Editor cannot grant themselves ownership directly');
select lives_ok($$update public.companies set name = 'Editor rename'$$, 'Editor company rename is filtered');
select is((select name from public.companies), 'Fixture Company A', 'Editor did not change company name');
select lives_ok($$
  insert into public.snapshots (id, company_id, parent_snapshot_id, as_of_date, opening_cash, reserve, data)
    values ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2025-04-01', 20000000, 10000000, '{}')
$$, 'Editor can append a same-tenant child snapshot');
select is((select created_by from public.snapshots where id = '30000000-0000-4000-8000-000000000003'), auth.uid(), 'Snapshot producer defaults to the authenticated editor');
select lives_ok($$
  insert into public.scenarios (id, company_id, snapshot_id, name, overrides)
    values ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 'Editor decision', '{}')
$$, 'Editor can append a same-tenant scenario');
select lives_ok($$
  insert into public.runs (id, company_id, scenario_id, snapshot_id, engine_version, result)
    values ('50000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 'fixture-v2', '{}')
$$, 'Editor can rerun an old scenario against a newer same-tenant snapshot');
select is((select created_by from public.runs where id = '50000000-0000-4000-8000-000000000003'), auth.uid(), 'Run producer defaults to the authenticated editor');

select throws_ok($$
  insert into public.snapshots (company_id, as_of_date, opening_cash, reserve, data)
    values ('20000000-0000-4000-8000-000000000002', '2025-04-01', 20000000, 10000000, '{}')
$$, '42501', null, 'Editor cannot insert another company snapshot');
select throws_ok($$
  insert into public.scenarios (company_id, snapshot_id, name, overrides)
    values ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Foreign decision', '{}')
$$, '42501', null, 'Editor cannot insert another company scenario');
select throws_ok($$
  insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result)
    values ('20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'fixture-v1', '{}')
$$, '42501', null, 'Editor cannot insert another company run');
select throws_ok($$
  insert into public.snapshots (company_id, as_of_date, opening_cash, reserve, data, created_by)
    values ('20000000-0000-4000-8000-000000000001', '2025-04-01', 20000000, 10000000, '{}', '10000000-0000-4000-8000-000000000001')
$$, '42501', null, 'Editor cannot forge the creator of an own company snapshot');
select throws_ok($$
  insert into public.scenarios (company_id, snapshot_id, name, overrides, created_by)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Forged decision', '{}', '10000000-0000-4000-8000-000000000001')
$$, '42501', null, 'Editor cannot forge the creator of an own company scenario');
select throws_ok($$
  insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result, created_by)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'fixture-v1', '{}', '10000000-0000-4000-8000-000000000001')
$$, '42501', null, 'Editor cannot forge the creator of an own company run');

select throws_ok($$
  insert into public.snapshots (company_id, parent_snapshot_id, as_of_date, opening_cash, reserve, data)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2025-04-01', 20000000, 10000000, '{}')
$$, '23503', null, 'Snapshot cannot link to a parent in another company');
select throws_ok($$
  insert into public.scenarios (company_id, snapshot_id, name, overrides)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'Foreign source', '{}')
$$, '23503', null, 'Scenario cannot link to another company snapshot');
select throws_ok($$
  insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'fixture-v1', '{}')
$$, '23503', null, 'Run cannot link to another company scenario');
select throws_ok($$
  insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'fixture-v1', '{}')
$$, '23503', null, 'Run cannot link to another company snapshot');

select throws_ok($$
  insert into public.snapshots (company_id, as_of_date, opening_cash, reserve, data)
    values ('20000000-0000-4000-8000-000000000001', '2025-04-01', 20000000, 10000000, jsonb_build_object('payload', repeat('x', 524288)))
$$, '23514', null, 'Database caps the size of snapshot JSON');
select throws_ok($$
  insert into public.scenarios (company_id, snapshot_id, name, overrides)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Oversized decision', jsonb_build_object('payload', repeat('x', 65536)))
$$, '23514', null, 'Database caps the size of scenario JSON');
select throws_ok($$
  insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'fixture-v1', jsonb_build_object('payload', repeat('x', 524288)))
$$, '23514', null, 'Database caps the size of run JSON');
select throws_ok($$
  insert into public.snapshots (company_id, as_of_date, opening_cash, reserve, data)
    values ('20000000-0000-4000-8000-000000000001', '2025-04-01', 20000000, -1, '{}')
$$, '23514', null, 'Database rejects a negative reserve');

select throws_ok('update public.snapshots set reserve = 0', '42501', null, 'Editor cannot update immutable snapshots');
select throws_ok('delete from public.snapshots', '42501', null, 'Editor cannot delete immutable snapshots');
select throws_ok($$update public.runs set result = '{"changed":true}'$$, '42501', null, 'Editor cannot update immutable runs');
select throws_ok('delete from public.runs', '42501', null, 'Editor cannot delete immutable runs');
select throws_ok('delete from public.scenarios', '42501', null, 'Editor cannot delete saved scenarios');
select throws_ok($$update public.scenarios set snapshot_id = '30000000-0000-4000-8000-000000000003'$$,
  '42501', null, 'Editor cannot rewrite scenario snapshot lineage');
select lives_ok($$update public.scenarios set name = 'Renamed by editor' where id = '40000000-0000-4000-8000-000000000001'$$,
  'Editor can rename a same-tenant scenario');
select is((select name from public.scenarios where id = '40000000-0000-4000-8000-000000000001'),
  'Renamed by editor', 'Own company scenario rename persisted');
select lives_ok($$update public.scenarios set name = 'Foreign rename' where id = '40000000-0000-4000-8000-000000000002'$$,
  'Cross-tenant scenario update is filtered');
reset role;

set local "request.jwt.claims" = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*) from public.memberships), 3::bigint, 'Owner sees only their company memberships');
select is((select token_hash from public.invitations), repeat('a', 64), 'Owner sees only their company invitations');
select throws_ok('insert into public.companies default values', '42501', null, 'Company creation requires the RPC even for an owner');
select throws_ok('delete from public.companies', '42501', null, 'No direct company deletion even for an owner');
select throws_ok('delete from public.memberships', '42501', null, 'No direct membership removal even for an owner');
select throws_ok('delete from public.invitations', '42501', null, 'No direct invitation removal even for an owner');
select throws_ok($$update public.companies set created_by = auth.uid()$$, '42501', null, 'Owner cannot replace company creator');
select lives_ok($$update public.companies set name = 'Renamed by owner' where id = '20000000-0000-4000-8000-000000000001'$$,
  'Owner can rename their own company');
select is((select name from public.companies), 'Renamed by owner', 'Owner rename persisted');
select lives_ok($$update public.companies set name = 'Foreign owner rename' where id = '20000000-0000-4000-8000-000000000002'$$,
  'Cross-tenant owner update is filtered');
reset role;

select is((select locale from public.profiles where user_id = '10000000-0000-4000-8000-000000000004'),
  'ar', 'Other tenant profile remained unchanged');
select is((select name from public.companies where id = '20000000-0000-4000-8000-000000000002'),
  'Fixture Company B', 'Other tenant company remained unchanged');
select is((select name from public.scenarios where id = '40000000-0000-4000-8000-000000000002'),
  'Decision B', 'Other tenant scenario remained unchanged');

select * from finish();
rollback;
