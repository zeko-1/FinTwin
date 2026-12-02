-- A verified session may initialize only its own profile and its locale.
grant insert (user_id, locale) on table public.profiles to authenticated;

create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Test access acknowledgement has its own timestamp.
alter table public.profiles add column test_terms_accepted_at timestamptz;
grant update (test_terms_accepted_at) on table public.profiles to authenticated;
