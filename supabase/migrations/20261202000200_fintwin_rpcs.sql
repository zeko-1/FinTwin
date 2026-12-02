-- Only these procedures expose writes that have no direct signed-in policy.

create function public.create_company(name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  company_name text := pg_catalog.btrim($1);
  new_company_id uuid;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;
  if company_name is null or company_name !~ '[^[:space:]]'
    or pg_catalog.char_length(company_name) > 120 then
    raise exception using errcode = '22023', message = 'invalid_company_name';
  end if;

  insert into public.companies (name, created_by)
    values (company_name, actor)
    returning id into new_company_id;
  insert into public.memberships (company_id, user_id, role)
    values (new_company_id, actor, 'owner');
  return new_company_id;
end;
$$;

create function public.create_invitation(company_id uuid, role public.member_role)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  new_token text;
  issued_at timestamptz;
begin
  if actor is null or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;
  if $2 is null or $2 = 'owner' then
    raise exception using errcode = '22023', message = 'invalid_invitation_role';
  end if;

  perform 1 from public.companies as company where company.id = $1 for update;
  if not found or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;

  new_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
  issued_at := pg_catalog.clock_timestamp();
  insert into public.invitations (company_id, role, token_hash, created_at, expires_at, created_by)
    values (
      $1, $2, pg_catalog.encode(extensions.digest(new_token, 'sha256'), 'hex'),
      issued_at, issued_at + interval '168 hours', actor
    );
  return new_token;
end;
$$;

create function public.accept_invitation(token text)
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
  -- This lookup does not take a lock. Take the company lock first, so a
  -- company deletion never waits on an invitation which waits on the company.
  select invitation.company_id into invited_company_id
    from public.invitations as invitation
    where invitation.token_hash = supplied_hash;
  if not found then
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;

  perform 1 from public.companies as company where company.id = invited_company_id for update;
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
    -- Raising rolls back the accepted_at update and leaves the member's role intact.
    raise exception using errcode = '22023', message = 'invalid_invitation';
  end if;
  return invited_company_id;
end;
$$;

create function public.change_member_role(company_id uuid, user_id uuid, role public.member_role)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_role public.member_role;
begin
  if auth.uid() is null or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;
  if $2 is null or $3 is null then
    raise exception using errcode = '22023', message = 'invalid_membership_change';
  end if;

  -- Version the shared lock row even if its data is unchanged, so concurrent
  -- removals/demotions also serialize under repeatable read.
  update public.companies as company set name = company.name where company.id = $1;
  if not found or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;

  select membership.role into existing_role
    from public.memberships as membership
    where membership.company_id = $1 and membership.user_id = $2;
  if not found then
    raise exception using errcode = 'P0002', message = 'member_not_found';
  end if;
  if existing_role = 'owner' and $3 <> 'owner' and not exists (
    select 1 from public.memberships as other
    where other.company_id = $1 and other.user_id <> $2 and other.role = 'owner'
  ) then
    raise exception using errcode = '23514', message = 'last_owner';
  end if;

  update public.memberships as membership set role = $3
    where membership.company_id = $1 and membership.user_id = $2;
  return found;
end;
$$;

create function public.remove_member(company_id uuid, user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_role public.member_role;
begin
  if auth.uid() is null or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;
  if $2 is null then
    raise exception using errcode = '22023', message = 'invalid_membership_change';
  end if;

  -- Same lock and version barrier used by change_member_role.
  update public.companies as company set name = company.name where company.id = $1;
  if not found or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;

  select membership.role into existing_role
    from public.memberships as membership
    where membership.company_id = $1 and membership.user_id = $2;
  if not found then
    raise exception using errcode = 'P0002', message = 'member_not_found';
  end if;
  if existing_role = 'owner' and not exists (
    select 1 from public.memberships as other
    where other.company_id = $1 and other.user_id <> $2 and other.role = 'owner'
  ) then
    raise exception using errcode = '23514', message = 'last_owner';
  end if;

  delete from public.memberships as membership
    where membership.company_id = $1 and membership.user_id = $2;
  return found;
end;
$$;

create function public.delete_company(company_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;

  perform 1 from public.companies as company where company.id = $1 for update;
  if not found or not coalesce(public.has_role($1, 'owner'), false) then
    raise exception using errcode = '42501', message = 'company_management_denied';
  end if;

  delete from public.companies as company where company.id = $1;
  return found;
end;
$$;

create function public.consume_ai_quota(daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  utc_day date := pg_catalog.timezone('UTC', pg_catalog.clock_timestamp())::date;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;
  if $1 is null or $1 < 1 then
    raise exception using errcode = '22023', message = 'invalid_daily_limit';
  end if;

  -- The guarded upsert rechecks the latest count under the conflict row lock.
  insert into public.ai_usage as usage_row (user_id, day, count)
    values (actor, utc_day, 1)
    on conflict (user_id, day) do update set count = usage_row.count + 1
    where usage_row.count < $1;
  return found;
end;
$$;

revoke all on function
  public.create_company(text),
  public.create_invitation(uuid, public.member_role),
  public.accept_invitation(text),
  public.change_member_role(uuid, uuid, public.member_role),
  public.remove_member(uuid, uuid),
  public.delete_company(uuid),
  public.consume_ai_quota(integer)
  from public, anon, authenticated, service_role;

grant execute on function
  public.create_company(text),
  public.create_invitation(uuid, public.member_role),
  public.accept_invitation(text),
  public.change_member_role(uuid, uuid, public.member_role),
  public.remove_member(uuid, uuid),
  public.delete_company(uuid),
  public.consume_ai_quota(integer)
  to authenticated;
