begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

insert into auth.users (id, aud, role, email) values
  ('12000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'profile-self@example.invalid'),
  ('12000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'profile-other@example.invalid');

set local "request.jwt.claim.sub" = '';
set local "request.jwt.claims" = '{"role":"anon"}';
set local role anon;
select throws_ok($$
  insert into public.profiles (user_id, locale) values ('12000000-0000-4000-8000-000000000001', 'ar')
$$, '42501', null, 'Anonymous callers cannot initialize a profile');
select throws_ok('update public.profiles set test_terms_accepted_at = now()',
  '42501', null, 'Anonymous callers cannot record the test acknowledgement');
reset role;

set local "request.jwt.claims" = '{"sub":"12000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is_empty('select 1 from public.profiles', 'First verified app visit begins without a profile');
select throws_ok($$
  insert into public.profiles (user_id, locale) values ('12000000-0000-4000-8000-000000000002', 'ar')
$$, '42501', null, 'Signed-in callers cannot initialize someone else''s profile');
select throws_ok($$
  insert into public.profiles (user_id, locale, terms_accepted_at) values (auth.uid(), 'ar', now())
$$, '42501', null, 'Profile creation does not record terms acceptance');
select throws_ok($$
  insert into public.profiles (user_id, locale, test_terms_accepted_at) values (auth.uid(), 'ar', now())
$$, '42501', null, 'Test acknowledgement requires an explicit update after profile creation');
select throws_ok($$
  insert into public.profiles (user_id, locale, ai_notice_accepted_at) values (auth.uid(), 'ar', now())
$$, '42501', null, 'Profile creation does not record AI notice acceptance');
select throws_ok($$
  insert into public.profiles (user_id, locale, created_at) values (auth.uid(), 'ar', now())
$$, '42501', null, 'Profile creation time stays managed by the database');
select throws_ok($$
  insert into public.profiles (user_id, locale) values (auth.uid(), 'de')
$$, '23514', null, 'Profile locale is constrained to Arabic or English');
select lives_ok($$
  insert into public.profiles (user_id, locale) values (auth.uid(), 'en')
$$, 'Signed-in user can initialize their profile');
select ok(exists (select 1 from public.profiles where user_id = auth.uid() and locale = 'en'
  and terms_accepted_at is null and test_terms_accepted_at is null and ai_notice_accepted_at is null),
  'Profile stores the selected language and empty acceptance fields');
select throws_ok($$
  insert into public.profiles (user_id, locale) values (auth.uid(), 'ar')
$$, '23505', null, 'Concurrent creation is bounded by the unique profile key');
select lives_ok($$
  update public.profiles set locale = 'ar' where user_id = auth.uid()
$$, 'Signed-in user can save their own locale preference');
select is((select locale from public.profiles where user_id = auth.uid()), 'ar'::text,
  'Updated locale persists on the same profile');
select lives_ok($$
  update public.profiles set test_terms_accepted_at = '2025-04-01T10:00:00Z'
    where user_id = auth.uid() and test_terms_accepted_at is null
$$, 'Signed-in user can record their test acknowledgement');
select lives_ok($$
  update public.profiles set test_terms_accepted_at = '2025-04-02T10:00:00Z'
    where user_id = auth.uid() and test_terms_accepted_at is null
$$, 'Retrying the conditional update preserves the prior acknowledgement');
select ok(exists (select 1 from public.profiles where user_id = auth.uid()
  and test_terms_accepted_at = '2025-04-01T10:00:00Z'::timestamptz
  and terms_accepted_at is null and ai_notice_accepted_at is null),
  'Test timestamp is stored in its own column');
reset role;

set local "request.jwt.claims" = '{"sub":"12000000-0000-4000-8000-000000000002","role":"authenticated"}';
set local role authenticated;
select lives_ok($$
  update public.profiles set test_terms_accepted_at = '2025-04-03T10:00:00Z'
    where user_id = '12000000-0000-4000-8000-000000000001'
$$, 'Another signed-in user cannot reach this profile through update');
reset role;
select is((select test_terms_accepted_at from public.profiles where user_id = '12000000-0000-4000-8000-000000000001'),
  '2025-04-01T10:00:00Z'::timestamptz, 'Another user did not change the recorded test acknowledgement');

select * from finish();
rollback;
