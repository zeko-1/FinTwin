begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(28);

insert into auth.users (id, aud, role, email) values
  ('14000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'departing-account@example.invalid'),
  ('14000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'remaining-owner@example.invalid'),
  ('14000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'shared-viewer@example.invalid'),
  ('14000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'unrelated-owner@example.invalid');
insert into public.profiles (user_id) values
  ('14000000-0000-4000-8000-000000000001'), ('14000000-0000-4000-8000-000000000002');
insert into public.ai_usage (user_id, count) values
  ('14000000-0000-4000-8000-000000000001', 8), ('14000000-0000-4000-8000-000000000002', 6);

insert into public.companies (id, name, created_by) values
  ('24000000-0000-4000-8000-000000000001', 'Shared account fixture', '14000000-0000-4000-8000-000000000001'),
  ('24000000-0000-4000-8000-000000000002', 'Departing account fixture', '14000000-0000-4000-8000-000000000001'),
  ('24000000-0000-4000-8000-000000000003', 'Unrelated account fixture', '14000000-0000-4000-8000-000000000004'),
  ('24000000-0000-4000-8000-000000000004', 'Blocked account fixture', '14000000-0000-4000-8000-000000000002');
insert into public.memberships (company_id, user_id, role) values
  ('24000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000001', 'owner'),
  ('24000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000002', 'owner'),
  ('24000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000003', 'viewer'),
  ('24000000-0000-4000-8000-000000000002', '14000000-0000-4000-8000-000000000001', 'owner'),
  ('24000000-0000-4000-8000-000000000003', '14000000-0000-4000-8000-000000000004', 'owner'),
  ('24000000-0000-4000-8000-000000000004', '14000000-0000-4000-8000-000000000002', 'owner');
insert into public.invitations (company_id, role, token_hash, expires_at, created_by) values
  ('24000000-0000-4000-8000-000000000001', 'viewer', repeat('4', 64), now() + interval '7 days', '14000000-0000-4000-8000-000000000001'),
  ('24000000-0000-4000-8000-000000000001', 'viewer', repeat('5', 64), now() + interval '7 days', '14000000-0000-4000-8000-000000000002'),
  ('24000000-0000-4000-8000-000000000002', 'viewer', repeat('6', 64), now() + interval '7 days', '14000000-0000-4000-8000-000000000001');

insert into public.snapshots (id, company_id, as_of_date, opening_cash, reserve, data, created_by)
select overlay(id::text placing '3' from 1 for 1)::uuid, id, '2025-03-31'::date, 1234, 432,
  '{"marker":"fixture-only"}'::jsonb, created_by
from public.companies where id in (
  '24000000-0000-4000-8000-000000000001', '24000000-0000-4000-8000-000000000002',
  '24000000-0000-4000-8000-000000000003', '24000000-0000-4000-8000-000000000004'
);
insert into public.snapshots (id, company_id, parent_snapshot_id, as_of_date, opening_cash, reserve, data, created_by)
values (
  '34000000-0000-4000-8000-000000000011', '24000000-0000-4000-8000-000000000001',
  '34000000-0000-4000-8000-000000000001', '2025-04-30', 4345, 321, '{}', '14000000-0000-4000-8000-000000000001'
);
insert into public.scenarios (id, company_id, snapshot_id, name, overrides, created_by)
select overlay(id::text placing '4' from 1 for 1)::uuid, company_id, id, 'Decision fixture', '{}'::jsonb, created_by
from public.snapshots where id in (
  '34000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000002',
  '34000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000004',
  '34000000-0000-4000-8000-000000000011'
);
insert into public.runs (id, company_id, scenario_id, snapshot_id, engine_version, result, created_by)
select overlay(id::text placing '5' from 1 for 1)::uuid, company_id, id, snapshot_id, 'fixture-v1',
  '{"marker":"fixture-result"}'::jsonb, created_by
from public.scenarios where id in (
  '44000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000002',
  '44000000-0000-4000-8000-000000000003', '44000000-0000-4000-8000-000000000004',
  '44000000-0000-4000-8000-000000000011'
);

-- Compare every attribute except the allowed provenance redaction after delete.
create temporary view shared_account_fixture as
  select id, to_jsonb(c) - 'created_by' as store from public.companies c where id = '24000000-0000-4000-8000-000000000001'
  union all select id, to_jsonb(s) - 'created_by' from public.snapshots s where company_id = '24000000-0000-4000-8000-000000000001'
  union all select id, to_jsonb(s) - 'created_by' from public.scenarios s where company_id = '24000000-0000-4000-8000-000000000001'
  union all select id, to_jsonb(r) - 'created_by' from public.runs r where company_id = '24000000-0000-4000-8000-000000000001';
create temporary table shared_account_before as select * from shared_account_fixture;

select ok(not has_function_privilege('anon', 'public.account_delete_status()', 'execute'), 'Anonymous has no deletion preflight grant');
select ok(not has_function_privilege('service_role', 'public.account_delete_status()', 'execute'), 'Preflight uses the caller session, not a privileged service client');
select ok(not has_function_privilege('authenticated', 'public.account_delete_requires_transfer(uuid)', 'execute'), 'Arbitrary user ownership queries are not exposed');
select ok(not has_function_privilege('authenticated', 'public.enforce_account_delete()', 'execute'), 'Account cleanup is only an internal trigger');

set local "request.jwt.claim.sub" = '';
set local "request.jwt.claims" = '{"role":"authenticated","sub":"14000000-0000-4000-8000-000000000001"}';
set local role authenticated;
select is(public.account_delete_status(), 'ready', 'First co-owner can leave when the other owner stays');
select throws_ok($$delete from auth.users where id = '14000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'Authenticated user cannot directly delete a row from auth.users');
select throws_ok($$
  insert into public.snapshots (company_id, as_of_date, opening_cash, reserve, data, created_by)
  values ('24000000-0000-4000-8000-000000000001', '2025-05-31', 1234, 432, '{}', null)
$$, '42501', null, 'An application writer still cannot insert a snapshot without its verified creator');
reset role;
set local "request.jwt.claims" = '{"role":"authenticated","sub":"14000000-0000-4000-8000-000000000002"}';
set local role authenticated;
select is(public.account_delete_status(), 'ready', 'Competing co-owner also has a successful preflight before either account leaves');
reset role;
set local "request.jwt.claims" = '{}';

-- Either the last-owner guard or a pending creator foreign-key action can
-- refuse this bulk statement, depending on PostgreSQL's row visitation order.
select lives_ok($$
  do $test_bulk_block$
  declare
    issue_constraint text;
    issue_message text;
  begin
    delete from auth.users where id in ('14000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000002');
    raise exception 'bulk deletion unexpectedly succeeded';
  exception when foreign_key_violation or check_violation then
    get stacked diagnostics issue_constraint = constraint_name, issue_message = message_text;
    if not coalesce(
      (sqlstate = '23503' and issue_constraint = 'companies_created_by_fkey')
      or (sqlstate = '23514' and issue_message = 'account_ownership_transfer_required'),
      false
    ) then
      raise;
    end if;
  end;
  $test_bulk_block$;
$$, 'Bulk Auth deletion with creator references cannot strand the viewer');
-- Remove the FK barrier for this fixture only, inside the same subtransaction
-- as the asserted failure, to independently exercise the last-owner guard.
select throws_ok($$
  do $test_bulk_delete$
  begin
    update public.companies set created_by = null where id = '24000000-0000-4000-8000-000000000001';
    delete from auth.users where id in ('14000000-0000-4000-8000-000000000001', '14000000-0000-4000-8000-000000000002');
  end;
  $test_bulk_delete$;
$$, '23514', 'account_ownership_transfer_required', 'Bulk hard-delete cannot strand the viewer even without the creator foreign-key barrier');
select is((select count(*) from public.memberships where company_id = '24000000-0000-4000-8000-000000000001' and role = 'owner'), 2::bigint,
  'Both owners still belong to the company after the blocked bulk deletions');
select is((select created_by from public.companies where id = '24000000-0000-4000-8000-000000000001'),
  '14000000-0000-4000-8000-000000000001'::uuid, 'The blocked bulk deletions leave company provenance unchanged');

select lives_ok($$delete from auth.users where id = '14000000-0000-4000-8000-000000000001'$$,
  'Auth hard-deletion succeeds for an eligible account');
select is_empty($$
  select id from auth.users where id = '14000000-0000-4000-8000-000000000001'
  union all select user_id from public.profiles where user_id = '14000000-0000-4000-8000-000000000001'
  union all select user_id from public.memberships where user_id = '14000000-0000-4000-8000-000000000001'
  union all select user_id from public.ai_usage where user_id = '14000000-0000-4000-8000-000000000001'
  union all select created_by from public.invitations where created_by = '14000000-0000-4000-8000-000000000001'
$$, 'No Auth row, profile, memberships, AI usage or authored invitations remain');
select is_empty($$
  select id from public.companies where id = '24000000-0000-4000-8000-000000000002'
  union all select company_id from public.memberships where company_id = '24000000-0000-4000-8000-000000000002'
  union all select company_id from public.invitations where company_id = '24000000-0000-4000-8000-000000000002'
  union all select company_id from public.snapshots where company_id = '24000000-0000-4000-8000-000000000002'
  union all select company_id from public.scenarios where company_id = '24000000-0000-4000-8000-000000000002'
  union all select company_id from public.runs where company_id = '24000000-0000-4000-8000-000000000002'
$$, 'The account’s one-member company and all its data are removed');
select results_eq(
  $$select id, store from shared_account_fixture order by id$$,
  $$select id, store from shared_account_before order by id$$,
  'Shared company records and all values and lineage except creator metadata are unchanged');
select is_empty($$
  select id from public.companies where id = '24000000-0000-4000-8000-000000000001' and created_by is not null
  union all select id from public.snapshots where company_id = '24000000-0000-4000-8000-000000000001' and created_by is not null
  union all select id from public.scenarios where company_id = '24000000-0000-4000-8000-000000000001' and created_by is not null
  union all select id from public.runs where company_id = '24000000-0000-4000-8000-000000000001' and created_by is not null
$$, 'Only the departed creator’s references are cleared in the retained rows');
select is((select count(*) from public.memberships where company_id = '24000000-0000-4000-8000-000000000001'), 2::bigint,
  'The other owner and viewer stay in the company');
select is((select count(*) from public.invitations where company_id = '24000000-0000-4000-8000-000000000001' and token_hash = repeat('5', 64)), 1::bigint,
  'The other owner’s invitation remains valid');
select is((select created_by from public.companies where id = '24000000-0000-4000-8000-000000000003'),
  '14000000-0000-4000-8000-000000000004'::uuid, 'Unrelated company provenance is untouched');
select is((select created_by from public.runs where id = '54000000-0000-4000-8000-000000000003'),
  '14000000-0000-4000-8000-000000000004'::uuid, 'Unrelated company runs remain intact');

set local "request.jwt.claims" = '{"role":"authenticated","sub":"14000000-0000-4000-8000-000000000002"}';
set local role authenticated;
select is(public.account_delete_status(), 'transfer_required', 'The remaining sole owner now needs to transfer ownership to leave the viewer’s company');
reset role;
set local "request.jwt.claims" = '{}';
select throws_ok($$delete from auth.users where id = '14000000-0000-4000-8000-000000000002'$$,
  '23514', 'account_ownership_transfer_required', 'Auth hard-deletion rechecks ownership even after an earlier successful preflight');
select is((select count(*) from auth.users where id = '14000000-0000-4000-8000-000000000002'), 1::bigint,
  'The blocked account remains');
select is((select count(*) from public.runs where id = '54000000-0000-4000-8000-000000000004'), 1::bigint,
  'Blocking the account deletion leaves its one-member company and data intact');
select is((select count from public.ai_usage where user_id = '14000000-0000-4000-8000-000000000002'), 6,
  'The blocked account quota remains intact');
select is((select count(*) from public.invitations where token_hash = repeat('5', 64)), 1::bigint,
  'A blocked account’s existing invitations remain intact');

set local "request.jwt.claims" = '{"role":"authenticated","sub":"14000000-0000-4000-8000-000000000001"}';
set local role authenticated;
select throws_ok($$select public.account_delete_status()$$,
  '42501', 'authentication_required', 'A stale JWT for a deleted account cannot run the preflight');
reset role;

select * from finish();
rollback;
