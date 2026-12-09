/**
 * Live Supabase access. Realtime events are a hint to refetch — the payload is ignored.
 * A partner's coordinates only come back from a SELECT, which RLS blocks when they
 * have not opted in or have gone dark.
 */

import { dataUrlToBlob } from './photo'
import { supabase } from './supabaseClient'
import type { LatLng } from './geo'
import { earnedAchievementKeys } from './game'
import type {
  Achievement,
  Crew,
  CrewMember,
  MissionCategory,
  MissionDraft,
  MissionStatus,
  MissionView,
  Profile,
  RelationshipStatus,
} from './types'

type Loose = Record<string, unknown>

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

function message(error: { message: string } | null, fallback: string): string {
  return error?.message || fallback
}

const CATEGORIES = new Set<MissionCategory>([
  'date_night',
  'adventure',
  'food_run',
  'memory',
  'surprise',
  'bucket_list',
])

const STATUSES = new Set<MissionStatus>(['planned', 'in_progress', 'completed', 'failed'])

function asProfile(row: Loose): Profile {
  return {
    id: String(row.id),
    codename: row.codename == null ? null : String(row.codename),
    avatar: row.avatar == null ? null : String(row.avatar),
    created_at: String(row.created_at ?? new Date().toISOString()),
  }
}

function asCrew(row: Loose): Crew {
  const status = String(row.relationship_status ?? 'dating')
  const relationship = (
    ['dating', 'engaged', 'married', 'complicated'] as const
  ).includes(status as RelationshipStatus)
    ? (status as RelationshipStatus)
    : 'dating'
  return {
    id: String(row.id),
    invite_code: String(row.invite_code),
    relationship_status: relationship,
    anniversary_date: row.anniversary_date == null ? null : String(row.anniversary_date),
    xp: Number(row.xp ?? 0),
    level: Number(row.level ?? 1),
    distance_together_m: Number(row.distance_together_m ?? 0),
    created_by: String(row.created_by),
    created_at: String(row.created_at ?? new Date().toISOString()),
  }
}

function asMember(row: Loose): CrewMember {
  return {
    crew_id: String(row.crew_id),
    user_id: String(row.user_id),
    sharing_location: Boolean(row.sharing_location),
    is_dark: Boolean(row.is_dark),
    joined_at: String(row.joined_at ?? new Date().toISOString()),
  }
}

function asMission(row: Loose): MissionView {
  const category = String(row.category ?? 'surprise')
  const status = String(row.status ?? 'planned')
  return {
    id: String(row.id),
    crew_id: String(row.crew_id),
    created_by: String(row.created_by),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    category: CATEGORIES.has(category as MissionCategory) ? (category as MissionCategory) : 'surprise',
    status: STATUSES.has(status as MissionStatus) ? (status as MissionStatus) : 'planned',
    lat: Number(row.lat),
    lng: Number(row.lng),
    scheduled_at: row.scheduled_at == null ? null : String(row.scheduled_at),
    xp_reward: Number(row.xp_reward ?? 0),
    is_secret: Boolean(row.is_secret),
    revealed_at: row.revealed_at == null ? null : String(row.revealed_at),
    photo_url: row.photo_url == null ? null : String(row.photo_url),
    checked_in: Boolean(row.checked_in),
    completed_at: row.completed_at == null ? null : String(row.completed_at),
    created_at: String(row.created_at ?? new Date().toISOString()),
    redacted: Boolean(row.redacted),
  }
}

export interface LiveSnapshot {
  profile: Profile | null
  partner: Profile | null
  crew: Crew | null
  meMember: CrewMember | null
  partnerMember: CrewMember | null
  myPin: LatLng | null
  partnerPin: LatLng | null
  missions: MissionView[]
  achievements: Achievement[]
}

async function signPhotos(missions: MissionView[]): Promise<MissionView[]> {
  const sb = client()
  return Promise.all(
    missions.map(async (mission) => {
      const photo = mission.photo_url
      if (!photo?.startsWith('sb:mission-photos/')) return mission
      const path = photo.slice('sb:mission-photos/'.length)
      const { data } = await sb.storage.from('mission-photos').createSignedUrl(path, 60 * 60)
      return { ...mission, photo_url: data?.signedUrl ?? null }
    }),
  )
}

export async function pullSnapshot(
  userId: string,
  privateFix: LatLng | null,
): Promise<{ ok: true; data: LiveSnapshot } | { ok: false; error: string }> {
  const sb = client()
  const profileRes = await sb.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (profileRes.error) return { ok: false, error: message(profileRes.error, 'Could not load your file.') }

  const memberRes = await sb.from('crew_members').select('*').eq('user_id', userId).maybeSingle()
  if (memberRes.error) return { ok: false, error: message(memberRes.error, 'Could not load your crew.') }

  const meMember = memberRes.data ? asMember(memberRes.data as Loose) : null
  if (!meMember) {
    return {
      ok: true,
      data: {
        profile: profileRes.data ? asProfile(profileRes.data as Loose) : null,
        partner: null,
        crew: null,
        meMember: null,
        partnerMember: null,
        myPin: privateFix,
        partnerPin: null,
        missions: [],
        achievements: [],
      },
    }
  }

  const [crewRes, membersRes, feedRes, achievementsRes, locationsRes] = await Promise.all([
    sb.from('crews').select('*').eq('id', meMember.crew_id).maybeSingle(),
    sb.from('crew_members').select('*').eq('crew_id', meMember.crew_id),
    sb.rpc('mission_feed'),
    sb.from('achievements').select('*').eq('crew_id', meMember.crew_id),
    sb.from('locations').select('*'),
  ])

  const failed = [crewRes.error, membersRes.error, feedRes.error, achievementsRes.error, locationsRes.error].find(Boolean)
  if (failed) return { ok: false, error: message(failed, 'The city did not answer.') }

  const members = ((membersRes.data ?? []) as Loose[]).map(asMember)
  const partnerMember = members.find((m) => m.user_id !== userId) ?? null
  let partner: Profile | null = null
  if (partnerMember) {
    const partnerRes = await sb.from('profiles').select('*').eq('id', partnerMember.user_id).maybeSingle()
    if (partnerRes.error) return { ok: false, error: message(partnerRes.error, 'Could not load your partner.') }
    partner = partnerRes.data ? asProfile(partnerRes.data as Loose) : null
  }

  const locations = ((locationsRes.data ?? []) as Loose[]).map((row) => ({
    user_id: String(row.user_id),
    lat: Number(row.lat),
    lng: Number(row.lng),
  }))
  const mine = locations.find((l) => l.user_id === userId)
  const theirs = partnerMember ? locations.find((l) => l.user_id === partnerMember.user_id) : undefined

  const missions = await signPhotos(((feedRes.data ?? []) as Loose[]).map(asMission))
  const achievements = ((achievementsRes.data ?? []) as Loose[]).map((row) => ({
    id: String(row.id),
    crew_id: String(row.crew_id),
    key: String(row.key),
    unlocked_at: String(row.unlocked_at ?? new Date().toISOString()),
  }))

  return {
    ok: true,
    data: {
      profile: profileRes.data ? asProfile(profileRes.data as Loose) : null,
      partner,
      crew: crewRes.data ? asCrew(crewRes.data as Loose) : null,
      meMember,
      partnerMember,
      myPin: privateFix ?? (mine ? { lat: mine.lat, lng: mine.lng } : null),
      partnerPin: theirs ? { lat: theirs.lat, lng: theirs.lng } : null,
      missions,
      achievements,
    },
  }
}

export async function liveSignIn(email: string, password: string) {
  const { data, error } = await client().auth.signInWithPassword({ email: email.trim(), password })
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const, userId: data.user?.id ?? '', email: data.user?.email ?? email }
}

export async function liveSignUp(email: string, password: string) {
  const { data, error } = await client().auth.signUp({ email: email.trim(), password })
  if (error) return { ok: false as const, error: error.message }
  if (!data.session || !data.user) {
    return {
      ok: false as const,
      error: 'Check your email to confirm, then log in. For a local project, turn off email confirmation in Supabase Auth settings.',
    }
  }
  return { ok: true as const, userId: data.user.id, email: data.user.email ?? email }
}

export async function liveSignOut() {
  const { error } = await client().auth.signOut()
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function liveSaveIdentity(userId: string, codename: string, avatar: string) {
  const { error } = await client().from('profiles').upsert({ id: userId, codename, avatar })
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function liveCreateCrew(code: string) {
  const { error } = await client().rpc('create_crew', { code })
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function liveJoinCrew(code: string) {
  const { error } = await client().rpc('join_crew', { code })
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function livePatchCrew(
  crewId: string,
  patch: Partial<Pick<Crew, 'relationship_status' | 'anniversary_date' | 'distance_together_m'>>,
) {
  const { error } = await client().from('crews').update(patch).eq('id', crewId)
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function livePatchMember(
  userId: string,
  patch: Partial<Pick<CrewMember, 'sharing_location' | 'is_dark'>>,
) {
  const { error } = await client().from('crew_members').update(patch).eq('user_id', userId)
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function liveDeleteLocation(userId: string) {
  const { error } = await client().from('locations').delete().eq('user_id', userId)
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function livePublishLocation(userId: string, fix: LatLng) {
  const { error } = await client().from('locations').upsert({
    user_id: userId,
    lat: fix.lat,
    lng: fix.lng,
    updated_at: new Date().toISOString(),
  })
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

async function maybeUpload(crewId: string, missionId: string, dataUrl: string | null) {
  if (!dataUrl?.startsWith('data:image/')) return null
  const blob = dataUrlToBlob(dataUrl)
  if (!blob) return null
  const path = `${crewId}/${missionId}.jpg`
  const { error } = await client()
    .storage.from('mission-photos')
    .upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
  if (error) return null
  return `sb:mission-photos/${path}`
}

export async function liveCreateMission(userId: string, crewId: string, draft: MissionDraft) {
  const { data, error } = await client()
    .from('missions')
    .insert({
      crew_id: crewId,
      created_by: userId,
      title: draft.title.trim(),
      description: draft.description.trim(),
      category: draft.category,
      status: 'planned',
      lat: draft.lat,
      lng: draft.lng,
      scheduled_at: draft.scheduled_at,
      xp_reward: draft.xp_reward,
      is_secret: draft.is_secret,
      photo_url: null,
    })
    .select('id')
    .single()
  if (error) return { ok: false as const, error: error.message }
  const id = String((data as Loose).id)
  const stored = await maybeUpload(crewId, id, draft.photo_url)
  if (stored) {
    await client().from('missions').update({ photo_url: stored }).eq('id', id)
  }
  return { ok: true as const, photoSkipped: Boolean(draft.photo_url) && !stored }
}

export async function liveUpdateMission(id: string, patch: Record<string, unknown>) {
  const { error } = await client().from('missions').update(patch).eq('id', id)
  if (error) return { ok: false as const, error: error.message }
  return { ok: true as const }
}

export async function liveSyncAchievements(crewId: string, missions: MissionView[]) {
  const earned = earnedAchievementKeys(
    missions.filter((m) => !m.redacted).map((m) => ({
      status: m.status,
      category: m.category,
      completed_at: m.completed_at,
      lat: m.lat,
      lng: m.lng,
      checked_in: m.checked_in,
      is_secret: m.is_secret,
      revealed_at: m.revealed_at,
    })),
  )
  if (earned.length === 0) return
  const rows = earned.map((key) => ({ crew_id: crewId, key }))
  await client().from('achievements').upsert(rows, { onConflict: 'crew_id,key', ignoreDuplicates: true })
}

/** Refetch on change. Private channel when the project has Realtime authorization on. */
export function subscribeCrew(crewId: string, onChange: () => void): () => void {
  const sb = client()
  let timer: ReturnType<typeof setTimeout> | null = null
  const kick = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(onChange, 250)
  }
  const channel = sb
    .channel(`crew-${crewId}`, { config: { private: true } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'missions', filter: `crew_id=eq.${crewId}` }, kick)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'locations' }, kick)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'crews', filter: `id=eq.${crewId}` }, kick)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'crew_members', filter: `crew_id=eq.${crewId}` }, kick)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'achievements', filter: `crew_id=eq.${crewId}` }, kick)
    .subscribe()
  const poll = setInterval(onChange, 8000)
  return () => {
    if (timer) clearTimeout(timer)
    clearInterval(poll)
    void sb.removeChannel(channel)
  }
}
