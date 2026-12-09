-- Partners in Crime
-- Run in the Supabase SQL editor after creating a project.
-- The anon key stays in the browser; these policies are the access control.
-- Keep the service-role key on the server only. This app never reads it.
--
-- Level curve, duplicated in src/lib/game.ts:
--   xp to reach level n (n > 1) = 50 * (n - 1) * n

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  codename text,
  avatar text,
  created_at timestamptz not null default now()
);

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  relationship_status text not null default 'dating'
    check (relationship_status in ('dating', 'engaged', 'married', 'complicated')),
  anniversary_date date,
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  distance_together_m double precision not null default 0,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.crew_members (
  crew_id uuid not null references public.crews (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  sharing_location boolean not null default false,
  is_dark boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);

-- v1 is one crew per player.
create unique index crew_members_one_crew on public.crew_members (user_id);

create table public.locations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  title text not null,
  description text not null default '',
  category text not null check (category in (
    'date_night', 'adventure', 'food_run', 'memory', 'surprise', 'bucket_list'
  )),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'completed', 'failed')),
  lat double precision not null,
  lng double precision not null,
  scheduled_at timestamptz,
  xp_reward integer not null default 100 check (xp_reward between 0 and 1000),
  is_secret boolean not null default false,
  revealed_at timestamptz,
  photo_url text,
  checked_in boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index missions_crew_idx on public.missions (crew_id);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  key text not null,
  unlocked_at timestamptz not null default now(),
  unique (crew_id, key)
);

-- Security definer helpers read membership without recursing through RLS.
create or replace function public.is_crew_member(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.crew_members
    where crew_id = cid and user_id = auth.uid()
  );
$$;

create or replace function public.shares_crew(other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.crew_members me
    join public.crew_members them on them.crew_id = me.crew_id
    where me.user_id = auth.uid() and them.user_id = other
  );
$$;

create or replace function public.my_crew_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select crew_id from public.crew_members where user_id = auth.uid() limit 1;
$$;

create or replace function public.level_from_xp(total integer)
returns integer
language plpgsql
immutable
as $$
declare
  lvl integer := 1;
  need integer;
begin
  if total is null or total < 0 then
    return 1;
  end if;
  loop
    need := 50 * lvl * (lvl + 1);
    exit when need > total or lvl >= 100;
    lvl := lvl + 1;
  end loop;
  return lvl;
end;
$$;

-- XP is awarded here, once, when a mission first becomes completed.
create or replace function public.award_mission_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    if new.completed_at is null then
      new.completed_at := now();
    end if;
    update public.crews
      set xp = xp + new.xp_reward,
          level = public.level_from_xp(xp + new.xp_reward)
      where id = new.crew_id;
  end if;
  return new;
end;
$$;

create trigger missions_award_xp
  before update on public.missions
  for each row execute function public.award_mission_xp();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Joining by code cannot be a plain SELECT: that would expose every crew to anyone
-- who can guess, or block the join because the player is not a member yet.
create or replace function public.create_crew(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.crew_members where user_id = auth.uid()) then
    raise exception 'Already in a crew';
  end if;
  if code !~ '^[A-Z0-9]{6}$' then
    raise exception 'Invite code must be 6 letters or digits';
  end if;
  insert into public.crews (invite_code, created_by)
  values (code, auth.uid())
  returning id into cid;
  insert into public.crew_members (crew_id, user_id) values (cid, auth.uid());
  return cid;
end;
$$;

create or replace function public.join_crew(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
  members integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.crew_members where user_id = auth.uid()) then
    raise exception 'Already in a crew';
  end if;
  select id into cid from public.crews where invite_code = upper(code);
  if cid is null then
    raise exception 'Unknown invite code';
  end if;
  select count(*) into members from public.crew_members where crew_id = cid;
  if members >= 2 then
    raise exception 'This crew already has two players';
  end if;
  insert into public.crew_members (crew_id, user_id) values (cid, auth.uid());
  return cid;
end;
$$;

-- Map feed. Unrevealed secrets keep a pin and lose the story.
create or replace function public.mission_feed()
returns table (
  id uuid,
  crew_id uuid,
  created_by uuid,
  title text,
  description text,
  category text,
  status text,
  lat double precision,
  lng double precision,
  scheduled_at timestamptz,
  xp_reward integer,
  is_secret boolean,
  revealed_at timestamptz,
  photo_url text,
  checked_in boolean,
  completed_at timestamptz,
  created_at timestamptz,
  redacted boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id,
    m.crew_id,
    m.created_by,
    case when hidden then '???' else m.title end,
    case when hidden then '' else m.description end,
    case when hidden then 'surprise' else m.category end,
    m.status,
    m.lat,
    m.lng,
    case when hidden then null else m.scheduled_at end,
    case when hidden then 0 else m.xp_reward end,
    m.is_secret,
    m.revealed_at,
    case when hidden then null else m.photo_url end,
    case when hidden then false else m.checked_in end,
    m.completed_at,
    m.created_at,
    hidden
  from public.missions m
  cross join lateral (
    select (m.is_secret and m.revealed_at is null and m.created_by is distinct from auth.uid()) as hidden
  ) flag
  where public.is_crew_member(m.crew_id);
$$;

alter table public.profiles enable row level security;
alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
alter table public.locations enable row level security;
alter table public.missions enable row level security;
alter table public.achievements enable row level security;

create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.shares_crew(id));
create policy profiles_insert on public.profiles
  for insert with check (id = auth.uid());
create policy profiles_update on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy crews_select on public.crews
  for select using (public.is_crew_member(id));
-- Clients may edit the shared dossier fields. XP and level move only through award_mission_xp.
create policy crews_update on public.crews
  for update using (public.is_crew_member(id)) with check (public.is_crew_member(id));

create policy members_select on public.crew_members
  for select using (public.is_crew_member(crew_id));
create policy members_update_self on public.crew_members
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Own location is always readable. A partner's row is readable only when they
-- opted in and are not dark. Go Dark deletes the row as well, so a stale pin
-- cannot linger in a client cache that skipped a refetch.
create policy locations_select on public.locations
  for select using (
    user_id = auth.uid()
    or (
      public.shares_crew(user_id)
      and exists (
        select 1 from public.crew_members cm
        where cm.user_id = locations.user_id
          and cm.sharing_location = true
          and cm.is_dark = false
      )
    )
  );
create policy locations_insert on public.locations
  for insert with check (user_id = auth.uid());
create policy locations_update on public.locations
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy locations_delete on public.locations
  for delete using (user_id = auth.uid());

-- Direct table reads hide unrevealed secrets. The map uses mission_feed() so the
-- partner still gets a locked pin without the title, photo, or description.
create policy missions_select on public.missions
  for select using (
    public.is_crew_member(crew_id)
    and (
      not is_secret
      or created_by = auth.uid()
      or revealed_at is not null
    )
  );
create policy missions_insert on public.missions
  for insert with check (public.is_crew_member(crew_id) and created_by = auth.uid());
create policy missions_update on public.missions
  for update using (
    public.is_crew_member(crew_id)
    and (
      not is_secret
      or created_by = auth.uid()
      or revealed_at is not null
    )
  )
  with check (public.is_crew_member(crew_id));

create policy achievements_select on public.achievements
  for select using (public.is_crew_member(crew_id));
create policy achievements_insert on public.achievements
  for insert with check (public.is_crew_member(crew_id));

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, update (relationship_status, anniversary_date, distance_together_m)
  on public.crews to authenticated;
grant select, update on public.crew_members to authenticated;
grant select, insert, update, delete on public.locations to authenticated;
grant select, insert, update on public.missions to authenticated;
grant select, insert on public.achievements to authenticated;

revoke all on function public.is_crew_member(uuid) from public;
revoke all on function public.shares_crew(uuid) from public;
revoke all on function public.my_crew_id() from public;
revoke all on function public.level_from_xp(integer) from public;
revoke all on function public.award_mission_xp() from public;
revoke all on function public.handle_new_user() from public;
revoke all on function public.create_crew(text) from public;
revoke all on function public.join_crew(text) from public;
revoke all on function public.mission_feed() from public;

grant execute on function public.is_crew_member(uuid) to authenticated;
grant execute on function public.shares_crew(uuid) to authenticated;
grant execute on function public.my_crew_id() to authenticated;
grant execute on function public.level_from_xp(integer) to authenticated;
grant execute on function public.create_crew(text) to authenticated;
grant execute on function public.join_crew(text) to authenticated;
grant execute on function public.mission_feed() to authenticated;

-- Realtime is a hint to refetch. The client does not render event payloads,
-- because a payload can outrun the RLS check on older Realtime setups.
do $$
begin
  alter publication supabase_realtime add table public.missions;
exception when duplicate_object or undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.locations;
exception when duplicate_object or undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.crews;
exception when duplicate_object or undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.crew_members;
exception when duplicate_object or undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.achievements;
exception when duplicate_object or undefined_object then null;
end $$;
