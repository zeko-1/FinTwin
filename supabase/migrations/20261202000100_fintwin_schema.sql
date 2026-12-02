create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- PostgreSQL enums sort by their declaration order. A smaller role is stronger.
create type public.member_role as enum ('owner', 'editor', 'viewer');

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  terms_accepted_at timestamptz,
  ai_notice_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.memberships (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);

create table public.invitations (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  role public.member_role not null check (role <> 'owner'),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

-- Validate company ownership of each lineage reference at the database boundary.
-- Related rows are only removed through the company cascade, not by deleting a
-- parent snapshot or by changing a scenario's source snapshot.
create table public.snapshots (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  parent_snapshot_id uuid,
  as_of_date date not null,
  opening_cash bigint not null,
  reserve bigint not null check (reserve >= 0),
  data jsonb not null check (pg_column_size(data) < 524288),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, parent_snapshot_id) references public.snapshots(company_id, id)
);

create table public.scenarios (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  snapshot_id uuid not null,
  name text not null check (char_length(name) between 1 and 160),
  overrides jsonb not null check (pg_column_size(overrides) < 65536),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, snapshot_id) references public.snapshots(company_id, id)
);

create table public.runs (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  scenario_id uuid not null,
  snapshot_id uuid not null,
  engine_version text not null,
  result jsonb not null check (pg_column_size(result) < 524288),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (company_id, scenario_id) references public.scenarios(company_id, id),
  foreign key (company_id, snapshot_id) references public.snapshots(company_id, id)
);

create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  count integer not null default 0,
  primary key (user_id, day)
);

create index snapshots_company_created_idx on public.snapshots (company_id, created_at desc);
create index scenarios_company_idx on public.scenarios (company_id);
create index runs_company_created_idx on public.runs (company_id, created_at desc);
create index runs_scenario_idx on public.runs (scenario_id);

alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.snapshots enable row level security;
alter table public.scenarios enable row level security;
alter table public.runs enable row level security;
alter table public.ai_usage enable row level security;

-- Evaluate membership as the migration owner without recursively invoking the
-- memberships policy. The caller and the lookup arguments remain separate.
create function public.has_role(company_id uuid, min_role public.member_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships as membership
    where membership.company_id = $1
      and membership.user_id = (select auth.uid())
      and membership.role <= $2
  );
$$;

-- Supabase projects can supply default grants. Start with none for frontend
-- roles, then grant only the operations backed by policies below.
revoke all on function public.has_role(uuid, public.member_role) from public, anon, authenticated;
grant execute on function public.has_role(uuid, public.member_role) to authenticated;
revoke all on type public.member_role from public, anon, authenticated;
grant usage on type public.member_role to authenticated;

revoke all on table
  public.profiles, public.companies, public.memberships, public.invitations,
  public.snapshots, public.scenarios, public.runs, public.ai_usage
from public, anon, authenticated;

grant select on table public.profiles, public.companies, public.memberships, public.invitations to authenticated;
grant update (locale, terms_accepted_at, ai_notice_accepted_at) on public.profiles to authenticated;
grant update (name) on public.companies to authenticated;
grant select, insert on table public.snapshots, public.scenarios, public.runs to authenticated;
grant update (name, overrides, updated_at) on public.scenarios to authenticated;

create policy profiles_read_self on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy companies_read_as_member on public.companies
  for select to authenticated using (public.has_role(id, 'viewer'));
create policy companies_rename_as_owner on public.companies
  for update to authenticated
  using (public.has_role(id, 'owner'))
  with check (public.has_role(id, 'owner'));

create policy memberships_read_self_or_owner on public.memberships
  for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role(company_id, 'owner'));

create policy invitations_read_as_owner on public.invitations
  for select to authenticated using (public.has_role(company_id, 'owner'));

create policy snapshots_read_as_member on public.snapshots
  for select to authenticated using (public.has_role(company_id, 'viewer'));
create policy snapshots_insert_as_editor on public.snapshots
  for insert to authenticated
  with check (public.has_role(company_id, 'editor') and created_by = (select auth.uid()));

create policy scenarios_read_as_member on public.scenarios
  for select to authenticated using (public.has_role(company_id, 'viewer'));
create policy scenarios_insert_as_editor on public.scenarios
  for insert to authenticated
  with check (public.has_role(company_id, 'editor') and created_by = (select auth.uid()));
create policy scenarios_update_as_editor on public.scenarios
  for update to authenticated
  using (public.has_role(company_id, 'editor'))
  with check (public.has_role(company_id, 'editor'));

create policy runs_read_as_member on public.runs
  for select to authenticated using (public.has_role(company_id, 'viewer'));
create policy runs_insert_as_editor on public.runs
  for insert to authenticated
  with check (public.has_role(company_id, 'editor') and created_by = (select auth.uid()));

-- No direct write policy for companies, memberships or invitations; their
-- privileged operations go through RPCs. ai_usage has no direct policies.
