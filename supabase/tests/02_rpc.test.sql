begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(61);

select is((
  select count(*) from pg_catalog.pg_proc as p
  join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname::text = any (array['has_role', 'create_company', 'create_invitation',
      'accept_invitation', 'change_member_role', 'remove_member', 'delete_company', 'consume_ai_quota'])
    and p.prosecdef
    and exists (select 1 from unnest(p.proconfig) as c(setting) where setting like 'search_path=%')
), 8::bigint, 'Tenant helper and seven RPCs are SECURITY DEFINER with explicit search_path');

insert into auth.users (id, aud, role, email) values
  ('11000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rpc-owner@example.invalid'),
  ('11000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rpc-editor@example.invalid'),
  ('11000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rpc-viewer@example.invalid'),
  ('11000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'rpc-other-owner@example.invalid'),
  ('11000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'rpc-outsider@example.invalid');

set local "request.jwt.claim.sub" = '';
set local "request.jwt.claims" = '{"role":"anon"}';
set local role anon;
select throws_ok(statement, '42501', null, format('Anonymous cannot call %s', rpc))
from (values
  ('has_role', $$select public.has_role('20000000-0000-4000-8000-000000000001', 'viewer')$$),
  ('create_company', $$select public.create_company('Anonymous company')$$),
  ('create_invitation', $$select public.create_invitation('20000000-0000-4000-8000-000000000001', 'viewer')$$),
  ('accept_invitation', $$select public.accept_invitation(repeat('a', 64))$$),
  ('change_member_role', $$select public.change_member_role('20000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', 'viewer')$$),
  ('remove_member', $$select public.remove_member('20000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001')$$),
  ('delete_company', $$select public.delete_company('20000000-0000-4000-8000-000000000001')$$),
  ('consume_ai_quota', $$select public.consume_ai_quota(1)$$)
) as cases(rpc, statement);
reset role;

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.create_company('   ')$$, '22023', null, 'Blank company name is rejected');
do $$ begin
  perform set_config('fintwin_test.company_a', public.create_company('RPC Company A')::text, true);
end $$;
select is((select created_by from public.companies where id = current_setting('fintwin_test.company_a')::uuid),
  auth.uid(), 'Company is created with the caller as creator');
select is((select role::text from public.memberships where company_id = current_setting('fintwin_test.company_a')::uuid and user_id = auth.uid()),
  'owner', 'Company creation also creates the caller owner membership');
select throws_ok($$select public.create_invitation(current_setting('fintwin_test.company_a')::uuid, 'owner')$$,
  '22023', null, 'Invitations cannot grant owner');

do $$ declare company uuid := current_setting('fintwin_test.company_a')::uuid; begin
  perform set_config('fintwin_test.invite_editor', public.create_invitation(company, 'editor'), true);
  perform set_config('fintwin_test.invite_viewer', public.create_invitation(company, 'viewer'), true);
  perform set_config('fintwin_test.invite_expired', public.create_invitation(company, 'viewer'), true);
  perform set_config('fintwin_test.invite_existing', public.create_invitation(company, 'viewer'), true);
end $$;
select ok(current_setting('fintwin_test.invite_editor') ~ '^[0-9a-f]{64}$', 'Invitation returns an opaque 32-byte token');
select ok(exists (
  select 1 from public.invitations where company_id = current_setting('fintwin_test.company_a')::uuid
    and role = 'editor' and token_hash = encode(sha256(convert_to(current_setting('fintwin_test.invite_editor'), 'UTF8')), 'hex')
    and token_hash <> current_setting('fintwin_test.invite_editor')
    and expires_at = created_at + interval '168 hours' and accepted_at is null
), 'Stored invitation holds only its hash and expires in seven days');
reset role;

-- Backdate a sacrificial invitation while satisfying any expiry-versus-creation check.
update public.invitations set created_at = now() - interval '8 days', expires_at = now() - interval '1 day'
where token_hash = encode(sha256(convert_to(current_setting('fintwin_test.invite_expired'), 'UTF8')), 'hex');

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000004","role":"authenticated"}';
set local role authenticated;
do $$ begin
  perform set_config('fintwin_test.company_b', public.create_company('RPC Company B')::text, true);
end $$;
select throws_ok($$select public.create_invitation(current_setting('fintwin_test.company_a')::uuid, 'editor')$$,
  '42501', null, 'An owner cannot issue invitations in another company');
select throws_ok($$select public.delete_company(current_setting('fintwin_test.company_a')::uuid)$$,
  '42501', null, 'An owner cannot delete another company');
select throws_ok($$select public.change_member_role(current_setting('fintwin_test.company_a')::uuid, '11000000-0000-4000-8000-000000000001', 'viewer')$$,
  '42501', null, 'An owner cannot demote a member in another company');
select throws_ok($$select public.remove_member(current_setting('fintwin_test.company_a')::uuid, '11000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'An owner cannot remove a member in another company');
reset role;

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000002","role":"authenticated"}';
set local role authenticated;
select is(public.accept_invitation(current_setting('fintwin_test.invite_editor')), current_setting('fintwin_test.company_a')::uuid,
  'Valid invitation enrolls its caller into the matching company');
select is((select role::text from public.memberships), 'editor', 'Recipient gets exactly the role assigned in the invite');
select throws_ok($$select public.accept_invitation(current_setting('fintwin_test.invite_existing'))$$,
  '22023', null, 'An existing member cannot overwrite their role by rejoining');
select is((select role::text from public.memberships), 'editor', 'Existing member kept their original role');
select throws_ok($$select public.create_invitation(current_setting('fintwin_test.company_a')::uuid, 'viewer')$$,
  '42501', null, 'Editor cannot issue invitations');
select throws_ok($$select public.change_member_role(current_setting('fintwin_test.company_a')::uuid, auth.uid(), 'owner')$$,
  '42501', null, 'Editor cannot promote themselves');
select throws_ok($$select public.remove_member(current_setting('fintwin_test.company_a')::uuid, '11000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'Editor cannot remove a member');
select throws_ok($$select public.delete_company(current_setting('fintwin_test.company_a')::uuid)$$,
  '42501', null, 'Editor cannot delete their company');
select throws_ok($$select public.consume_ai_quota(0)$$, '22023', null, 'Nonpositive quota is rejected');
select is(public.consume_ai_quota(2), true, 'First request fits the daily quota');
select is(public.consume_ai_quota(2), true, 'Second request fits the daily quota');
select is(public.consume_ai_quota(2), false, 'Request after the daily cap is refused');
reset role;

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.accept_invitation(current_setting('fintwin_test.invite_expired'))$$,
  '22023', null, 'Expired invitation cannot enroll a new member');
select is_empty('select 1 from public.memberships', 'Expired invite left no membership');
select is(public.accept_invitation(current_setting('fintwin_test.invite_viewer')), current_setting('fintwin_test.company_a')::uuid,
  'Viewer can accept a fresh invitation');
select is((select role::text from public.memberships), 'viewer', 'Viewer gets no privileged role');
select throws_ok($$select public.delete_company(current_setting('fintwin_test.company_a')::uuid)$$,
  '42501', null, 'Viewer cannot delete their company');
select is(public.consume_ai_quota(2), true, 'A different user has their own daily quota');
reset role;

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000005","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.accept_invitation(current_setting('fintwin_test.invite_editor'))$$,
  '22023', null, 'A different recipient cannot reuse an accepted token');
select is_empty('select 1 from public.memberships', 'Reused invitation left no membership');
reset role;

select is((select count from public.ai_usage where day = (now() at time zone 'UTC')::date
  and user_id = '11000000-0000-4000-8000-000000000002'), 2, 'Denied third attempt did not increment the UTC quota counter');
select is((select count from public.ai_usage where day = (now() at time zone 'UTC')::date
  and user_id = '11000000-0000-4000-8000-000000000003'), 1, 'Separate user has a separate daily counter');
select ok(exists (select 1 from public.invitations where accepted_at is not null
  and token_hash = encode(sha256(convert_to(current_setting('fintwin_test.invite_editor'), 'UTF8')), 'hex')),
  'Successful acceptance marks the invitation used');
select ok(exists (select 1 from public.invitations where accepted_at is null
  and token_hash = encode(sha256(convert_to(current_setting('fintwin_test.invite_existing'), 'UTF8')), 'hex')),
  'Rejected enrollment did not consume an otherwise valid invitation');

-- Give deletion real parent/child lineage, including a rerun on a later snapshot.
insert into public.snapshots (id, company_id, as_of_date, opening_cash, reserve, data, created_by) values
  ('31000000-0000-4000-8000-000000000001', current_setting('fintwin_test.company_a')::uuid, '2025-03-31', 20000000, 10000000, '{}', '11000000-0000-4000-8000-000000000001'),
  ('31000000-0000-4000-8000-000000000003', current_setting('fintwin_test.company_b')::uuid, '2025-03-31', 30000000, 10000000, '{}', '11000000-0000-4000-8000-000000000004');
insert into public.snapshots (id, company_id, parent_snapshot_id, as_of_date, opening_cash, reserve, data, created_by) values
  ('31000000-0000-4000-8000-000000000002', current_setting('fintwin_test.company_a')::uuid, '31000000-0000-4000-8000-000000000001', '2025-04-01', 20000000, 10000000, '{}', '11000000-0000-4000-8000-000000000001');
insert into public.scenarios (id, company_id, snapshot_id, name, overrides, created_by) values
  ('41000000-0000-4000-8000-000000000001', current_setting('fintwin_test.company_a')::uuid, '31000000-0000-4000-8000-000000000001', 'Fixture decision', '{}', '11000000-0000-4000-8000-000000000001');
insert into public.runs (company_id, scenario_id, snapshot_id, engine_version, result, created_by) values
  (current_setting('fintwin_test.company_a')::uuid, '41000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', 'fixture-v1', '{}', '11000000-0000-4000-8000-000000000001'),
  (current_setting('fintwin_test.company_a')::uuid, '41000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000002', 'fixture-v1', '{}', '11000000-0000-4000-8000-000000000001');

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.remove_member(current_setting('fintwin_test.company_a')::uuid, auth.uid())$$,
  '23514', null, 'Last owner cannot remove themselves');
select throws_ok($$select public.change_member_role(current_setting('fintwin_test.company_a')::uuid, auth.uid(), 'editor')$$,
  '23514', null, 'Last owner cannot demote themselves');
select is((select count(*) from public.memberships where role = 'owner'), 1::bigint, 'Owner remains after failed changes');
select is(public.change_member_role(current_setting('fintwin_test.company_a')::uuid, '11000000-0000-4000-8000-000000000003', 'owner'),
  true, 'Owner can transfer ownership by promoting a member first');
select is(public.change_member_role(current_setting('fintwin_test.company_a')::uuid, auth.uid(), 'editor'),
  true, 'Original owner may step down once another owner exists');
select throws_ok($$select public.delete_company(current_setting('fintwin_test.company_a')::uuid)$$,
  '42501', null, 'A demoted owner loses company deletion permission');
reset role;

set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local role authenticated;
select is(public.remove_member(current_setting('fintwin_test.company_a')::uuid, '11000000-0000-4000-8000-000000000002'),
  true, 'New owner may remove an editor');
select is_empty($$select 1 from public.memberships where user_id = '11000000-0000-4000-8000-000000000002'$$,
  'Removed membership is gone');
select is(public.delete_company(current_setting('fintwin_test.company_a')::uuid), true, 'New owner can delete their own company');
reset role;

select is_empty($$select 1 from public.companies where id = current_setting('fintwin_test.company_a')::uuid$$, 'Deleted company row is gone');
select is_empty(format('select 1 from public.%I where company_id = current_setting(%L)::uuid', relation, 'fintwin_test.company_a'),
  'Company deletion removed dependent ' || relation)
from unnest(array['memberships', 'invitations', 'snapshots', 'scenarios', 'runs']) as t(relation);
select is((select name from public.companies where id = current_setting('fintwin_test.company_b')::uuid),
  'RPC Company B', 'Deleting company A does not delete company B');
select is((select count(*) from public.snapshots where company_id = current_setting('fintwin_test.company_b')::uuid),
  1::bigint, 'Other tenant snapshot survived the deletion');
select ok(exists (select 1 from auth.users where id = '11000000-0000-4000-8000-000000000003'),
  'Deleting a company does not remove its owner user account');

select * from finish();
rollback;
