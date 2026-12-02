-- A hard-deleted account must not erase the shared company's business records
-- or attribute them to a different person. App writes remain insert-only for
-- snapshots and runs. The foreign-key action clears only creator metadata.
alter table public.companies
  alter column created_by drop not null,
  drop constraint companies_created_by_fkey,
  add constraint companies_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;

alter table public.snapshots alter column created_by drop not null;
alter table public.scenarios alter column created_by drop not null;
alter table public.runs alter column created_by drop not null;

-- The original financial tables validated the actor on insert without an Auth
-- FK. Clear any already-orphaned actor references before enforcing the FK.
update public.snapshots as stored set created_by = null
  where stored.created_by is not null and not exists (select 1 from auth.users as actor where actor.id = stored.created_by);
update public.scenarios as stored set created_by = null
  where stored.created_by is not null and not exists (select 1 from auth.users as actor where actor.id = stored.created_by);
update public.runs as stored set created_by = null
  where stored.created_by is not null and not exists (select 1 from auth.users as actor where actor.id = stored.created_by);

alter table public.snapshots add constraint snapshots_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.scenarios add constraint scenarios_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.runs add constraint runs_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;

create index memberships_user_company_idx on public.memberships (user_id, company_id);
create index companies_creator_idx on public.companies (created_by) where created_by is not null;
create index invitations_creator_idx on public.invitations (created_by);
create index snapshots_creator_idx on public.snapshots (created_by) where created_by is not null;
create index scenarios_creator_idx on public.scenarios (created_by) where created_by is not null;
create index runs_creator_idx on public.runs (created_by) where created_by is not null;

create function public.account_delete_requires_transfer(user_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships as mine
    where mine.user_id = $1 and mine.role = 'owner'
      and exists (
        select 1 from public.memberships as peer
        where peer.company_id = mine.company_id and peer.user_id <> $1
      )
      and not exists (
        select 1 from public.memberships as peer
        where peer.company_id = mine.company_id and peer.user_id <> $1 and peer.role = 'owner'
      )
  );
$$;

-- Advisory preflight for the caller's own account. It does not replace the
-- locked recheck inside the same transaction as the actual Auth deletion.
create function public.account_delete_status()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null or not exists (select 1 from auth.users as actor where actor.id = actor_id) then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;
  if public.account_delete_requires_transfer(actor_id) then
    return 'transfer_required';
  end if;
  return 'ready';
end;
$$;

create function public.enforce_account_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  locked_company_id uuid;
begin
  -- Match the company-row lock/version used by membership changes. Use a
  -- stable order when two departing users share more than one company.
  for locked_company_id in
    select mine.company_id from public.memberships as mine
    where mine.user_id = old.id order by mine.company_id
  loop
    update public.companies as company set name = company.name where company.id = locked_company_id;
  end loop;

  if public.account_delete_requires_transfer(old.id) then
    raise exception using errcode = '23514', message = 'account_ownership_transfer_required';
  end if;

  -- Only a company whose only member is its departing owner is deleted.
  -- The same company cascade used by delete_company handles its full lineage.
  delete from public.companies as company using public.memberships as mine
  where company.id = mine.company_id and mine.user_id = old.id and mine.role = 'owner'
    and not exists (
      select 1 from public.memberships as peer
      where peer.company_id = company.id and peer.user_id <> old.id
    );

  -- Do not retain tokens issued by the departing account or remove memberships
  -- for other people who had accepted them earlier.
  delete from public.invitations as invitation where invitation.created_by = old.id;
  -- Make the membership removal visible to a later BEFORE trigger in the same
  -- bulk Auth statement. The Auth foreign-key cascade alone runs afterward.
  delete from public.memberships as member where member.user_id = old.id;
  return old;
end;
$$;

revoke all on function public.account_delete_requires_transfer(uuid), public.enforce_account_delete(),
  public.account_delete_status() from public, anon, authenticated, service_role;
grant execute on function public.account_delete_status() to authenticated;

create trigger fintwin_account_delete
  before delete on auth.users
  for each row execute function public.enforce_account_delete();

-- The invitation transaction must version the same company row as other
-- membership mutations. A concurrent account deletion must either see the
-- accepted invite (READ COMMITTED) or fail safely (if using a stricter snapshot).
create or replace function public.accept_invitation(token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  supplied_hash text;
  invited_company_id uuid;
  invited_role public.member_role;
  accepted_time timestamptz;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;
  if $1 is null or pg_catalog.char_length($1) <> 64 or $1 !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;

  supplied_hash := pg_catalog.encode(extensions.digest($1, 'sha256'), 'hex');
  -- Resolve the token without locking it, then take the company lock first.
  select invitation.company_id into invited_company_id
    from public.invitations as invitation
    where invitation.token_hash = supplied_hash;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;

  update public.companies as company set name = company.name where company.id = invited_company_id;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;

  accepted_time := pg_catalog.clock_timestamp();
  update public.invitations as invitation
    set accepted_at = accepted_time
    where invitation.company_id = invited_company_id
      and invitation.token_hash = supplied_hash
      and invitation.accepted_at is null
      and invitation.expires_at > accepted_time
    returning invitation.role into invited_role;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;

  insert into public.memberships (company_id, user_id, role)
    values (invited_company_id, actor, invited_role)
    on conflict on constraint memberships_pkey do nothing;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;
  return invited_company_id;
end;
$$;
