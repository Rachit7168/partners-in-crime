/**
 * Demo Mode database. The whole crew lives in localStorage on this device, so secret
 * mission text is present in storage — the projection below is what the UI may render.
 * Live mode uses Postgres RLS instead of this file.
 */

import {
  clampXp,
  cleanCodename,
  earnedAchievementKeys,
  levelFromXp,
  presentMission,
  safeAvatar,
  sanitizePhotoUrl,
  isBucketUnlocked,
} from './game'
import type { LatLng } from './geo'
import type {
  Achievement,
  ActionResult,
  CrewMember,
  DemoDatabase,
  DemoUser,
  Mission,
  MissionDraft,
  MissionView,
  Notice,
  NoticeKind,
  Profile,
  RelationshipStatus,
} from './types'

export const STORAGE_KEY = 'partners-in-crime.demo.v1'

export function emptyDb(): DemoDatabase {
  return {
    version: 1,
    users: [],
    sessionUserId: null,
    profiles: [],
    crews: [],
    members: [],
    locations: [],
    missions: [],
    achievements: [],
    notifications: [],
  }
}

export function loadDb(): DemoDatabase | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DemoDatabase
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.users)) return null
    return parsed
  } catch {
    return null
  }
}

export function saveDb(db: DemoDatabase): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
}

export async function hashPassword(email: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`pic.v1|${email.trim().toLowerCase()}|${password}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

export interface PinContext {
  /** Animated position for the other member. Ignored when they are dark or not sharing. */
  sim: LatLng | null
  /** This device's GPS fix. Only the signed-in player ever sees it. */
  privateFix: LatLng | null
}

export interface CrewProjection {
  userId: string
  email: string | null
  profile: Profile | null
  partner: Profile | null
  crew: DemoDatabase['crews'][number] | null
  meMember: CrewMember | null
  partnerMember: CrewMember | null
  myPin: LatLng | null
  partnerPin: LatLng | null
  missions: MissionView[]
  achievements: Achievement[]
  notifications: Notice[]
  unread: number
}

export function projectCrew(db: DemoDatabase, viewerId: string, ctx: PinContext): CrewProjection {
  const email = db.users.find((u) => u.id === viewerId)?.email ?? null
  const profile = db.profiles.find((p) => p.id === viewerId) ?? null
  const meMember = db.members.find((m) => m.user_id === viewerId) ?? null
  const crew = meMember ? db.crews.find((c) => c.id === meMember.crew_id) ?? null : null
  const partnerMember = crew
    ? db.members.find((m) => m.crew_id === crew.id && m.user_id !== viewerId) ?? null
    : null
  const partner = partnerMember
    ? db.profiles.find((p) => p.id === partnerMember.user_id) ?? null
    : null

  const mine = db.locations.find((l) => l.user_id === viewerId) ?? null
  const myPin = ctx.privateFix ?? (mine ? { lat: mine.lat, lng: mine.lng } : null)

  // Partners only receive a pin when sharing is on and Go Dark is off.
  const partnerVisible = Boolean(
    partnerMember && partnerMember.sharing_location && !partnerMember.is_dark,
  )
  let partnerPin: LatLng | null = null
  if (partnerVisible && partnerMember) {
    const row = db.locations.find((l) => l.user_id === partnerMember.user_id)
    // Never replace an opted-in real or legacy device fix with a simulated coordinate.
    if (ctx.sim && row?.source === 'sample') partnerPin = ctx.sim
    else if (row) partnerPin = { lat: row.lat, lng: row.lng }
  }

  const missions = crew
    ? db.missions
        .filter((m) => m.crew_id === crew.id)
        .map((m) => presentMission(m, viewerId))
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    : []

  const achievements = crew ? db.achievements.filter((a) => a.crew_id === crew.id) : []
  const notifications = db.notifications
    .filter((n) => n.for_user_id === viewerId && !n.dismissed && (!crew || n.crew_id === crew.id))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))

  return {
    userId: viewerId,
    email,
    profile,
    partner,
    crew,
    meMember,
    partnerMember,
    myPin,
    partnerPin,
    missions,
    achievements,
    notifications,
    unread: notifications.filter((n) => !n.read).length,
  }
}

function fail(error: string): ActionResult<DemoDatabase> {
  return { ok: false, error }
}

export function signUpUser(
  db: DemoDatabase,
  email: string,
  passwordHash: string,
  now = new Date(),
): ActionResult<DemoDatabase> {
  const normalized = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return fail('Enter a real email address.')
  if (db.users.some((u) => u.email === normalized)) return fail('That email is already on a file.')
  const id = crypto.randomUUID()
  const user: DemoUser = {
    id,
    email: normalized,
    passwordHash,
    created_at: now.toISOString(),
  }
  const profile: Profile = {
    id,
    codename: null,
    avatar: '🕶️',
    created_at: now.toISOString(),
  }
  return {
    ok: true,
    data: {
      ...db,
      users: [...db.users, user],
      profiles: [...db.profiles, profile],
      sessionUserId: id,
    },
  }
}

export function signInUser(
  db: DemoDatabase,
  email: string,
  passwordHash: string,
): ActionResult<DemoDatabase> {
  const normalized = email.trim().toLowerCase()
  const user = db.users.find((u) => u.email === normalized)
  if (!user || user.passwordHash !== passwordHash) return fail('Unknown email or password.')
  return { ok: true, data: { ...db, sessionUserId: user.id } }
}

export function signOutUser(db: DemoDatabase): DemoDatabase {
  return { ...db, sessionUserId: null }
}

export function setIdentity(
  db: DemoDatabase,
  userId: string,
  codename: string,
  avatar: string,
): ActionResult<DemoDatabase> {
  const name = cleanCodename(codename)
  if (name.length < 2) return fail('Codename needs at least 2 characters.')
  const face = safeAvatar(avatar)
  if (!db.profiles.some((p) => p.id === userId)) return fail('No profile for that player.')
  return {
    ok: true,
    data: {
      ...db,
      profiles: db.profiles.map((p) =>
        p.id === userId ? { ...p, codename: name, avatar: face } : p,
      ),
    },
  }
}

export function createCrew(
  db: DemoDatabase,
  userId: string,
  code: string,
  now = new Date(),
): ActionResult<DemoDatabase> {
  if (db.members.some((m) => m.user_id === userId)) return fail("You're already in a crew.")
  if (!/^[A-Z0-9]{6}$/.test(code)) return fail('Invite code must be 6 letters or digits.')
  if (db.crews.some((c) => c.invite_code === code)) return fail('That code is taken. Try again.')
  const id = crypto.randomUUID()
  return {
    ok: true,
    data: {
      ...db,
      crews: [
        ...db.crews,
        {
          id,
          invite_code: code,
          relationship_status: 'dating',
          anniversary_date: null,
          xp: 0,
          level: 1,
          distance_together_m: 0,
          created_by: userId,
          created_at: now.toISOString(),
        },
      ],
      members: [
        ...db.members,
        {
          crew_id: id,
          user_id: userId,
          sharing_location: false,
          is_dark: false,
          joined_at: now.toISOString(),
        },
      ],
    },
  }
}

export function joinCrew(
  db: DemoDatabase,
  userId: string,
  code: string,
  now = new Date(),
): ActionResult<DemoDatabase> {
  if (db.members.some((m) => m.user_id === userId)) return fail("You're already in a crew.")
  const crew = db.crews.find((c) => c.invite_code === code)
  if (!crew) return fail('Unknown invite code.')
  const count = db.members.filter((m) => m.crew_id === crew.id).length
  if (count >= 2) return fail('This crew already has two players.')
  return {
    ok: true,
    data: {
      ...db,
      members: [
        ...db.members,
        {
          crew_id: crew.id,
          user_id: userId,
          sharing_location: false,
          is_dark: false,
          joined_at: now.toISOString(),
        },
      ],
    },
  }
}

export function setRelationship(
  db: DemoDatabase,
  userId: string,
  status: RelationshipStatus,
): ActionResult<DemoDatabase> {
  const member = db.members.find((m) => m.user_id === userId)
  if (!member) return fail('Join a crew first.')
  return {
    ok: true,
    data: {
      ...db,
      crews: db.crews.map((c) =>
        c.id === member.crew_id ? { ...c, relationship_status: status } : c,
      ),
    },
  }
}

export function setAnniversary(
  db: DemoDatabase,
  userId: string,
  date: string | null,
): ActionResult<DemoDatabase> {
  const member = db.members.find((m) => m.user_id === userId)
  if (!member) return fail('Join a crew first.')
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('Use a real date.')
  return {
    ok: true,
    data: {
      ...db,
      crews: db.crews.map((c) =>
        c.id === member.crew_id ? { ...c, anniversary_date: date } : c,
      ),
    },
  }
}

export function setSharing(
  db: DemoDatabase,
  userId: string,
  sharing: boolean,
): DemoDatabase {
  return {
    ...db,
    members: db.members.map((m) =>
      m.user_id === userId
        ? { ...m, sharing_location: sharing, is_dark: sharing ? m.is_dark : false }
        : m,
    ),
    // Turning sharing off drops the published pin. The row is the thing a partner could read.
    locations: sharing ? db.locations : db.locations.filter((l) => l.user_id !== userId),
  }
}

export function setDark(db: DemoDatabase, userId: string, dark: boolean): DemoDatabase {
  return {
    ...db,
    members: db.members.map((m) => (m.user_id === userId ? { ...m, is_dark: dark } : m)),
  }
}

export function upsertLocation(
  db: DemoDatabase,
  userId: string,
  fix: LatLng,
  now = new Date(),
): DemoDatabase {
  const member = db.members.find((m) => m.user_id === userId)
  // Consent gate. A dark or opted-out player never writes a shared coordinate.
  if (!member || !member.sharing_location || member.is_dark) return db
  const next = {
    user_id: userId,
    lat: fix.lat,
    lng: fix.lng,
    updated_at: now.toISOString(),
    source: 'device' as const,
  }
  const exists = db.locations.some((l) => l.user_id === userId)
  return {
    ...db,
    locations: exists
      ? db.locations.map((l) => (l.user_id === userId ? next : l))
      : [...db.locations, next],
  }
}

export function addTogetherDistance(
  db: DemoDatabase,
  userId: string,
  meters: number,
): DemoDatabase {
  if (meters <= 0) return db
  const member = db.members.find((m) => m.user_id === userId)
  if (!member) return db
  return {
    ...db,
    crews: db.crews.map((c) =>
      c.id === member.crew_id
        ? { ...c, distance_together_m: c.distance_together_m + meters }
        : c,
    ),
  }
}

function nameOf(db: DemoDatabase, userId: string): string {
  return (db.profiles.find((p) => p.id === userId)?.codename || 'Partner').toUpperCase()
}

function notifyOther(
  db: DemoDatabase,
  actorId: string,
  crewId: string,
  kind: NoticeKind,
  title: string,
  body: string,
  now: Date,
): DemoDatabase {
  const other = db.members.find((m) => m.crew_id === crewId && m.user_id !== actorId)
  if (!other) return db
  const notice: Notice = {
    id: crypto.randomUUID(),
    crew_id: crewId,
    for_user_id: other.user_id,
    kind,
    title,
    body,
    created_at: now.toISOString(),
    read: false,
    dismissed: false,
  }
  return { ...db, notifications: [notice, ...db.notifications].slice(0, 40) }
}

export function syncAchievements(db: DemoDatabase, now = new Date()): DemoDatabase {
  let achievements = db.achievements
  let changed = false
  for (const crew of db.crews) {
    const missions = db.missions.filter((m) => m.crew_id === crew.id)
    for (const key of earnedAchievementKeys(missions, now)) {
      if (achievements.some((a) => a.crew_id === crew.id && a.key === key)) continue
      const row: Achievement = {
        id: crypto.randomUUID(),
        crew_id: crew.id,
        key,
        unlocked_at: now.toISOString(),
      }
      achievements = [...achievements, row]
      changed = true
    }
  }
  return changed ? { ...db, achievements } : db
}

export function createMission(
  db: DemoDatabase,
  userId: string,
  draft: MissionDraft,
  now = new Date(),
): ActionResult<DemoDatabase> {
  const member = db.members.find((m) => m.user_id === userId)
  if (!member) return fail('Join a crew first.')
  const title = draft.title.trim().slice(0, 60)
  if (title.length < 2) return fail('Give the mission a title.')
  if (!Number.isFinite(draft.lat) || !Number.isFinite(draft.lng)) return fail('Drop the pin on the map.')
  const mission: Mission = {
    id: crypto.randomUUID(),
    crew_id: member.crew_id,
    created_by: userId,
    title,
    description: draft.description.trim().slice(0, 400),
    category: draft.category,
    status: 'planned',
    lat: draft.lat,
    lng: draft.lng,
    scheduled_at: draft.scheduled_at,
    xp_reward: clampXp(draft.xp_reward),
    is_secret: draft.is_secret,
    revealed_at: null,
    photo_url: sanitizePhotoUrl(draft.photo_url),
    checked_in: false,
    completed_at: null,
    created_at: now.toISOString(),
  }
  let next: DemoDatabase = { ...db, missions: [mission, ...db.missions] }
  const body = draft.is_secret
    ? 'A classified mark appeared on the map.'
    : mission.title
  next = notifyOther(
    next,
    userId,
    member.crew_id,
    'mission_created',
    `${nameOf(db, userId)} dropped a pin`,
    body,
    now,
  )
  return { ok: true, data: next }
}

function requireMission(db: DemoDatabase, missionId: string, userId: string): ActionResult<Mission> {
  const mission = db.missions.find((m) => m.id === missionId)
  if (!mission) return { ok: false, error: 'That mission is gone.' }
  const member = db.members.find((m) => m.user_id === userId && m.crew_id === mission.crew_id)
  if (!member) return { ok: false, error: 'Not your crew.' }
  return { ok: true, data: mission }
}

export function startMission(
  db: DemoDatabase,
  missionId: string,
  userId: string,
  pins: { self: LatLng | null; partner: LatLng | null },
): ActionResult<DemoDatabase> {
  const found = requireMission(db, missionId, userId)
  if (!found.ok) return found
  const mission = found.data
  if (mission.status !== 'planned') return fail('Only a planned mission can start.')
  if (presentMission(mission, userId).redacted) return fail('This one is still classified.')
  if (!isBucketUnlocked(mission, pins.self, pins.partner)) {
    return fail('Bucket-list pins open when you are both within 100 m, or after a check-in.')
  }
  return {
    ok: true,
    data: {
      ...db,
      missions: db.missions.map((m) =>
        m.id === missionId ? { ...m, status: 'in_progress' } : m,
      ),
    },
  }
}

export function completeMission(
  db: DemoDatabase,
  missionId: string,
  userId: string,
  now = new Date(),
): ActionResult<DemoDatabase> {
  const found = requireMission(db, missionId, userId)
  if (!found.ok) return found
  const mission = found.data
  if (mission.status === 'completed') return { ok: true, data: db }
  if (mission.status !== 'in_progress') return fail('Start the mission before you close it.')
  if (presentMission(mission, userId).redacted) return fail('This one is still classified.')
  const missions = db.missions.map((m) =>
    m.id === missionId
      ? { ...m, status: 'completed' as const, completed_at: now.toISOString() }
      : m,
  )
  const crews = db.crews.map((c) => {
    if (c.id !== mission.crew_id) return c
    const xp = c.xp + mission.xp_reward
    return { ...c, xp, level: levelFromXp(xp) }
  })
  let next: DemoDatabase = { ...db, missions, crews }
  next = syncAchievements(next, now)
  const hidden = mission.is_secret && !mission.revealed_at
  next = notifyOther(
    next,
    userId,
    mission.crew_id,
    'mission_completed',
    `${nameOf(db, userId)} closed a job`,
    hidden ? 'A classified mission was completed.' : mission.title,
    now,
  )
  return { ok: true, data: next }
}

export function failMission(
  db: DemoDatabase,
  missionId: string,
  userId: string,
): ActionResult<DemoDatabase> {
  const found = requireMission(db, missionId, userId)
  if (!found.ok) return found
  if (found.data.status === 'completed') return fail("A closed job stays on the record.")
  if (presentMission(found.data, userId).redacted) return fail('This one is still classified.')
  return {
    ok: true,
    data: {
      ...db,
      missions: db.missions.map((m) =>
        m.id === missionId ? { ...m, status: 'failed', completed_at: null } : m,
      ),
    },
  }
}

export function retryMission(
  db: DemoDatabase,
  missionId: string,
  userId: string,
): ActionResult<DemoDatabase> {
  const found = requireMission(db, missionId, userId)
  if (!found.ok) return found
  if (found.data.status !== 'failed') return fail('Only a skipped job can be retried.')
  return {
    ok: true,
    data: {
      ...db,
      missions: db.missions.map((m) =>
        m.id === missionId ? { ...m, status: 'planned', completed_at: null } : m,
      ),
    },
  }
}

export function revealMission(
  db: DemoDatabase,
  missionId: string,
  userId: string,
  now = new Date(),
): ActionResult<DemoDatabase> {
  const found = requireMission(db, missionId, userId)
  if (!found.ok) return found
  const mission = found.data
  if (!mission.is_secret) return fail("That mission isn't a secret.")
  if (mission.created_by !== userId) return fail('Only the partner who planted it can blow the cover.')
  if (mission.revealed_at) return { ok: true, data: db }
  let next: DemoDatabase = {
    ...db,
    missions: db.missions.map((m) =>
      m.id === missionId ? { ...m, revealed_at: now.toISOString() } : m,
    ),
  }
  next = syncAchievements(next, now)
  next = notifyOther(
    next,
    userId,
    mission.crew_id,
    'mission_created',
    `${nameOf(db, userId)} blew the cover`,
    mission.title,
    now,
  )
  return { ok: true, data: next }
}

export function checkInMission(
  db: DemoDatabase,
  missionId: string,
  userId: string,
  now = new Date(),
): ActionResult<DemoDatabase> {
  const found = requireMission(db, missionId, userId)
  if (!found.ok) return found
  if (presentMission(found.data, userId).redacted) return fail('This one is still classified.')
  if (found.data.category !== 'bucket_list') return fail('Check-in is for bucket-list pins.')
  let next: DemoDatabase = {
    ...db,
    missions: db.missions.map((m) => (m.id === missionId ? { ...m, checked_in: true } : m)),
  }
  next = syncAchievements(next, now)
  return { ok: true, data: next }
}

export function addNotice(
  db: DemoDatabase,
  notice: Omit<Notice, 'id' | 'read' | 'dismissed' | 'created_at'> & { created_at?: string },
  now = new Date(),
): DemoDatabase {
  const row: Notice = {
    id: crypto.randomUUID(),
    read: false,
    dismissed: false,
    created_at: notice.created_at ?? now.toISOString(),
    crew_id: notice.crew_id,
    for_user_id: notice.for_user_id,
    kind: notice.kind,
    title: notice.title,
    body: notice.body,
  }
  const recent = db.notifications.find(
    (n) =>
      n.for_user_id === row.for_user_id &&
      n.kind === row.kind &&
      now.getTime() - new Date(n.created_at).getTime() < 30 * 60 * 1000,
  )
  if (recent && row.kind === 'partner_nearby') return db
  return { ...db, notifications: [row, ...db.notifications].slice(0, 40) }
}

export function markNoticesRead(db: DemoDatabase, userId: string): DemoDatabase {
  return {
    ...db,
    notifications: db.notifications.map((n) =>
      n.for_user_id === userId ? { ...n, read: true } : n,
    ),
  }
}

export function dismissNotice(db: DemoDatabase, userId: string, noticeId: string): DemoDatabase {
  return {
    ...db,
    notifications: db.notifications.map((n) =>
      n.id === noticeId && n.for_user_id === userId ? { ...n, dismissed: true, read: true } : n,
    ),
  }
}

export function swapSession(db: DemoDatabase, userId: string): ActionResult<DemoDatabase> {
  const me = db.members.find((m) => m.user_id === userId)
  if (!me) return fail('Join a crew first.')
  const other = db.members.find((m) => m.crew_id === me.crew_id && m.user_id !== userId)
  if (!other) return fail('Your partner has not joined yet.')
  return { ok: true, data: { ...db, sessionUserId: other.user_id } }
}
