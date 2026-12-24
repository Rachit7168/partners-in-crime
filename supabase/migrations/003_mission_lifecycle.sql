-- Keep the browser's mission lifecycle rules at the database boundary too.
-- Existing installations should apply this after 001_init.sql (and 002_storage.sql if used).

-- New jobs created by authenticated players always start as planned. The sample
-- SQL seed runs as a privileged migration user and can still insert historical jobs.
drop policy if exists missions_insert on public.missions;
create policy missions_insert on public.missions
  for insert with check (
    public.is_crew_member(crew_id)
    and created_by = auth.uid()
    and status = 'planned'
    and completed_at is null
  );

-- The existing BEFORE UPDATE trigger already calls this function. Enforce legal
-- transitions here, including the terminal completed state, before awarding XP.
create or replace function public.award_mission_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.crew_id is distinct from old.crew_id or new.created_by is distinct from old.created_by then
    raise exception 'Mission crew and creator cannot change';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'planned' and new.status in ('in_progress', 'failed'))
      or (old.status = 'in_progress' and new.status in ('completed', 'failed'))
      or (old.status = 'failed' and new.status = 'planned')
    ) then
      raise exception 'Invalid mission status transition: % to %', old.status, new.status;
    end if;
  end if;

  if old.status = 'completed' then
    -- Revealing a completed secret may still update the row, but its original
    -- completion and reward are part of the permanent record.
    if new.xp_reward is distinct from old.xp_reward then
      raise exception 'A completed mission reward cannot change';
    end if;
    new.completed_at := old.completed_at;
  elsif new.status = 'completed' then
    new.completed_at := now();
    update public.crews
      set xp = xp + new.xp_reward,
          level = public.level_from_xp(xp + new.xp_reward)
      where id = new.crew_id;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;
