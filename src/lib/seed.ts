/**
 * Sample crew for Demo Mode and the story the SQL seed mirrors.
 * Dates are relative to "now" so wanted level and heat streak stay meaningful
 * whenever the file is opened.
 */

import { hashPassword } from './demoDb'
import { earnedAchievementKeys, levelFromXp } from './game'
import { DEMO_CITY, orbitPoint } from './geo'
import type { Achievement, ActionResult, DemoDatabase, Mission } from './types'

export const ROOK_ID = '11111111-1111-4111-8111-111111111111'
export const VELVET_ID = '22222222-2222-4222-8222-222222222222'
export const CREW_ID = '33333333-3333-4333-8333-333333333333'
export const DEMO_CODE = 'NEON7X'
export const DEMO_PASSWORD = 'open-city'
export const ROOK_EMAIL = 'rook@demo.partners'
export const VELVET_EMAIL = 'velvet@demo.partners'

const MISSION_IDS = {
  tiles: '44444444-4444-4444-8444-444444444441',
  sugar: '44444444-4444-4444-8444-444444444442',
  tram: '44444444-4444-4444-8444-444444444443',
  letter: '44444444-4444-4444-8444-444444444444',
  whisper: '44444444-4444-4444-8444-444444444445',
  crown: '44444444-4444-4444-8444-444444444446',
} as const

function daysAgo(now: Date, days: number, hours: number, minutes: number): string {
  const d = new Date(now.getTime())
  d.setDate(d.getDate() - days)
  d.setHours(hours, minutes, 0, 0)
  return d.toISOString()
}

function daysAhead(now: Date, days: number, hours: number, minutes: number): string {
  const d = new Date(now.getTime())
  d.setDate(d.getDate() + days)
  d.setHours(hours, minutes, 0, 0)
  return d.toISOString()
}

export async function buildSeed(now = new Date()): Promise<DemoDatabase> {
  const rookHash = await hashPassword(ROOK_EMAIL, DEMO_PASSWORD)
  const velvetHash = await hashPassword(VELVET_EMAIL, DEMO_PASSWORD)
  const velvetPin = orbitPoint(0, DEMO_CITY)
  const sugarAt = daysAgo(now, 1, 23, 42)
  const tilesAt = daysAgo(now, 9, 19, 20)
  const xp = 150 + 100

  const missions: Mission[] = [
    {
      id: MISSION_IDS.tiles,
      crew_id: CREW_ID,
      created_by: ROOK_ID,
      title: 'Sundown on the Tiles',
      description: 'Watch the river go copper from the viewpoint. No phones for the first ten minutes.',
      category: 'date_night',
      status: 'completed',
      lat: 38.7098,
      lng: -9.1476,
      scheduled_at: tilesAt,
      xp_reward: 150,
      is_secret: false,
      revealed_at: null,
      photo_url: null,
      checked_in: false,
      completed_at: tilesAt,
      created_at: daysAgo(now, 12, 11, 0),
    },
    {
      id: MISSION_IDS.sugar,
      crew_id: CREW_ID,
      created_by: VELVET_ID,
      title: 'After Hours Sugar',
      description: 'Two custard tarts, eaten standing up, then a walk with nowhere to be.',
      category: 'food_run',
      status: 'completed',
      lat: 38.7109,
      lng: -9.1442,
      scheduled_at: sugarAt,
      xp_reward: 100,
      is_secret: false,
      revealed_at: null,
      photo_url: null,
      checked_in: false,
      completed_at: sugarAt,
      created_at: daysAgo(now, 2, 16, 5),
    },
    {
      id: MISSION_IDS.tram,
      crew_id: CREW_ID,
      created_by: ROOK_ID,
      title: 'The 28 Line',
      description: 'Ride until the car empties. Get off wherever the city looks unfamiliar.',
      category: 'adventure',
      status: 'in_progress',
      lat: 38.7136,
      lng: -9.1358,
      scheduled_at: daysAhead(now, 1, 18, 0),
      xp_reward: 140,
      is_secret: false,
      revealed_at: null,
      photo_url: null,
      checked_in: false,
      completed_at: null,
      created_at: daysAgo(now, 3, 9, 30),
    },
    {
      id: MISSION_IDS.letter,
      crew_id: CREW_ID,
      created_by: ROOK_ID,
      title: 'Letter in the Alfama',
      description: 'Leave a note under the tile you pick. Read it next spring.',
      category: 'memory',
      status: 'planned',
      lat: 38.7124,
      lng: -9.1302,
      scheduled_at: daysAhead(now, 5, 16, 0),
      xp_reward: 90,
      is_secret: false,
      revealed_at: null,
      photo_url: null,
      checked_in: false,
      completed_at: null,
      created_at: daysAgo(now, 4, 20, 15),
    },
    {
      id: MISSION_IDS.whisper,
      crew_id: CREW_ID,
      created_by: VELVET_ID,
      title: "Velvet's Whisper",
      description: 'A door, a password, and a table already booked under a name that is not yours.',
      category: 'surprise',
      status: 'planned',
      lat: 38.7074,
      lng: -9.1438,
      scheduled_at: daysAhead(now, 3, 21, 0),
      xp_reward: 180,
      is_secret: true,
      revealed_at: null,
      photo_url: null,
      checked_in: false,
      completed_at: null,
      created_at: daysAgo(now, 0, Math.max(0, now.getHours() - 2), 10),
    },
    {
      id: MISSION_IDS.crown,
      crew_id: CREW_ID,
      created_by: ROOK_ID,
      title: 'The Crown Gate',
      description: 'Stand in the castle gateway together and check in. The city is the prize.',
      category: 'bucket_list',
      status: 'planned',
      lat: 38.7139,
      lng: -9.1334,
      scheduled_at: daysAhead(now, 12, 11, 0),
      xp_reward: 200,
      is_secret: false,
      revealed_at: null,
      photo_url: null,
      checked_in: false,
      completed_at: null,
      created_at: daysAgo(now, 6, 13, 0),
    },
  ]

  const base: DemoDatabase = {
    version: 1,
    users: [
      { id: ROOK_ID, email: ROOK_EMAIL, passwordHash: rookHash, created_at: daysAgo(now, 40, 12, 0) },
      { id: VELVET_ID, email: VELVET_EMAIL, passwordHash: velvetHash, created_at: daysAgo(now, 40, 12, 5) },
    ],
    sessionUserId: ROOK_ID,
    profiles: [
      { id: ROOK_ID, codename: 'Rook', avatar: '🦊', created_at: daysAgo(now, 40, 12, 0) },
      { id: VELVET_ID, codename: 'Velvet', avatar: '🌹', created_at: daysAgo(now, 40, 12, 5) },
    ],
    crews: [
      {
        id: CREW_ID,
        invite_code: DEMO_CODE,
        relationship_status: 'dating',
        anniversary_date: '2025-06-21',
        xp,
        level: levelFromXp(xp),
        distance_together_m: 18_600,
        created_by: ROOK_ID,
        created_at: daysAgo(now, 40, 12, 10),
      },
    ],
    members: [
      {
        crew_id: CREW_ID,
        user_id: ROOK_ID,
        sharing_location: true,
        is_dark: false,
        joined_at: daysAgo(now, 40, 12, 10),
      },
      {
        crew_id: CREW_ID,
        user_id: VELVET_ID,
        sharing_location: true,
        is_dark: false,
        joined_at: daysAgo(now, 39, 18, 0),
      },
    ],
    locations: [
      { user_id: ROOK_ID, lat: 38.7096, lng: -9.1384, updated_at: now.toISOString(), source: 'sample' },
      { user_id: VELVET_ID, lat: velvetPin.lat, lng: velvetPin.lng, updated_at: now.toISOString(), source: 'sample' },
    ],
    missions,
    achievements: [],
    notifications: [
      {
        id: '55555555-5555-4555-8555-555555555551',
        crew_id: CREW_ID,
        for_user_id: ROOK_ID,
        kind: 'mission_created',
        title: 'VELVET dropped a pin',
        body: 'A classified mark appeared on the map.',
        created_at: daysAgo(now, 0, Math.max(0, now.getHours() - 1), 12),
        read: false,
        dismissed: false,
      },
      {
        id: '55555555-5555-4555-8555-555555555552',
        crew_id: CREW_ID,
        for_user_id: ROOK_ID,
        kind: 'mission_completed',
        title: 'VELVET closed a job',
        body: 'After Hours Sugar',
        created_at: sugarAt,
        read: true,
        dismissed: false,
      },
    ],
  }

  const keys = earnedAchievementKeys(missions, now)
  const achievements: Achievement[] = keys.map((key, index) => ({
    id: `66666666-6666-4666-8666-66666666666${index}`,
    crew_id: CREW_ID,
    key,
    unlocked_at: key === 'midnight_run' ? sugarAt : tilesAt,
  }))

  return { ...base, achievements }
}

export const SAMPLE_MISSION_COUNT = 6


/** Open the sample crew without replacing any existing local accounts or memories.
 * Explicit resets replace only the seeded crew, not unrelated local data.
 */
export async function openSampleCrew(
  db: DemoDatabase,
  reset = false,
): Promise<ActionResult<DemoDatabase>> {
  const existing = db.crews.some((crew) => crew.id === CREW_ID)
  if (existing && !reset) return { ok: true, data: { ...db, sessionUserId: ROOK_ID } }
  const sampleIds = new Set([ROOK_ID, VELVET_ID])
  const sampleEmails = new Set([ROOK_EMAIL, VELVET_EMAIL])
  if (db.users.some((user) => sampleEmails.has(user.email) && !sampleIds.has(user.id))) {
    return { ok: false, error: 'A local account already uses a sample email. Sign in to that account instead.' }
  }
  if (db.crews.some((crew) => crew.id !== CREW_ID && crew.invite_code === DEMO_CODE)) {
    return { ok: false, error: 'A local crew already uses the sample invite code. Sign in to your own crew instead.' }
  }
  const seed = await buildSeed()
  return {
    ok: true,
    data: {
      ...db,
      sessionUserId: ROOK_ID,
      users: [...db.users.filter((row) => !sampleIds.has(row.id)), ...seed.users],
      profiles: [...db.profiles.filter((row) => !sampleIds.has(row.id)), ...seed.profiles],
      crews: [...db.crews.filter((row) => row.id !== CREW_ID), ...seed.crews],
      members: [...db.members.filter((row) => row.crew_id !== CREW_ID && !sampleIds.has(row.user_id)), ...seed.members],
      locations: [...db.locations.filter((row) => !sampleIds.has(row.user_id)), ...seed.locations],
      missions: [...db.missions.filter((row) => row.crew_id !== CREW_ID), ...seed.missions],
      achievements: [...db.achievements.filter((row) => row.crew_id !== CREW_ID), ...seed.achievements],
      notifications: [...db.notifications.filter((row) => row.crew_id !== CREW_ID), ...seed.notifications],
    },
  }
}
