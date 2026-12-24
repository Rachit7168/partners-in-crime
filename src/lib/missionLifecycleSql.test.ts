import initSql from '../../supabase/migrations/001_init.sql?raw'
import lifecycleSql from '../../supabase/migrations/003_mission_lifecycle.sql?raw'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { expect, it } from 'vitest'

const player = '10000000-0000-4000-8000-000000000001'
const crew = '20000000-0000-4000-8000-000000000001'
const mission = '30000000-0000-4000-8000-000000000001'
const other = '30000000-0000-4000-8000-000000000002'

it('enforces the actual mission lifecycle SQL and awards XP once', async () => {
  // In-memory PostgreSQL; only the Supabase auth.uid() interface is stubbed.
  const db = new PGlite({ extensions: { pgcrypto } })
  try {
    await db.exec(`
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
    `)
    await db.exec(initSql)
    await db.exec(lifecycleSql)
    await db.exec(`
      insert into auth.users values ('${player}');
      insert into public.crews(id, invite_code, created_by) values ('${crew}', 'ABC123', '${player}');
      insert into public.crew_members(crew_id, user_id) values ('${crew}', '${player}');
      set request.jwt.claim.sub = '${player}';
      set role authenticated;
    `)
    const insert = (id: string, status: string) => db.exec(`
      insert into public.missions(id, crew_id, created_by, title, category, lat, lng, xp_reward, is_secret, status)
      values ('${id}', '${crew}', '${player}', 'Synthetic date', 'date_night', 0, 0, 100, true, '${status}')
    `)
    const status = (next: string) => db.exec(`update public.missions set status='${next}' where id='${mission}'`)
    const scoreboard = async () => (await db.query<{ xp: number; level: number }>('select xp, level from public.crews')).rows[0]
    const record = async () => (await db.query<{ status: string; completed_at: Date | null }>('select status,completed_at from public.missions')).rows[0]

    await expect(insert(other, 'completed')).rejects.toThrow(/row-level security/i)
    await insert(mission, 'planned')
    await expect(status('completed')).rejects.toThrow(/invalid mission status transition/i)
    expect(await scoreboard()).toEqual({ xp: 0, level: 1 })
    await status('failed')
    await status('planned')
    await status('in_progress')
    await status('failed')
    await status('planned')
    await status('in_progress')
    await status('completed')
    expect(await scoreboard()).toEqual({ xp: 100, level: 2 })
    const before = await record()
    expect(before.status).toBe('completed')
    expect(before.completed_at).toBeTruthy()

    await status('completed')
    await expect(status('planned')).rejects.toThrow(/invalid mission status transition/i)
    await expect(status('failed')).rejects.toThrow(/invalid mission status transition/i)
    await expect(db.exec(`update public.missions set xp_reward=900 where id='${mission}'`)).rejects.toThrow(/completed mission reward/i)
    await db.exec(`update public.missions set completed_at=null, revealed_at=now() where id='${mission}'`)
    expect(await record()).toEqual(before)
    expect(await scoreboard()).toEqual({ xp: 100, level: 2 })
  } finally {
    await db.close()
  }
}, 30_000)
