/**
 * Relationship rules. These pure functions are the source of truth for the status screen.
 * The SQL helper `level_from_xp` in supabase/migrations must use the same curve:
 *   xp to reach level n (n > 1) = 50 * (n - 1) * n
 *   level 1 = 0, level 2 = 100, level 3 = 300, level 4 = 600, level 5 = 1000.
 */

import type { MissionCategory, MissionView, RelationshipStatus } from './types'
import { bothWithin, type LatLng } from './geo'

export function xpToReach(level: number): number {
  if (level <= 1) return 0
  return 50 * (level - 1) * level
}

export function levelFromXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp))
  let level = 1
  while (level < 100 && xpToReach(level + 1) <= safe) level += 1
  return level
}

export interface XpBar {
  level: number
  xp: number
  into: number
  span: number
  ratio: number
}

export function xpBar(xp: number): XpBar {
  const safe = Math.max(0, Math.floor(xp))
  const level = levelFromXp(safe)
  const start = xpToReach(level)
  const end = xpToReach(level + 1)
  const into = safe - start
  const span = Math.max(1, end - start)
  return { level, xp: safe, into, span, ratio: Math.min(1, into / span) }
}

/**
 * Wanted level is how in sync the crew has been lately.
 * Completions in the last 7 days: 0 → 1 star, 1 → 2, 2 → 3, 3 → 4, 4 or more → 5.
 * One star is the floor so a quiet week still shows a pulse, not an empty board.
 */
export function wantedLevel(completedInLast7Days: number): number {
  const n = Math.max(0, Math.floor(completedInLast7Days))
  if (n <= 0) return 1
  if (n === 1) return 2
  if (n === 2) return 3
  if (n === 3) return 4
  return 5
}

/** Monday 00:00 in the local timezone for the week containing `date`. */
export function startOfWeek(date: Date): number {
  const d = new Date(date.getTime())
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d.getTime()
}

function previousWeek(weekStartMs: number): number {
  const d = new Date(weekStartMs)
  d.setDate(d.getDate() - 7)
  return startOfWeek(d)
}

/**
 * Consecutive weeks with at least one completed mission.
 * The current week is allowed to still be open: if it has no completion yet, the streak
 * is the run ending last week. A missed week before that breaks it.
 */
export function heatStreak(
  completedAt: Array<string | null | undefined>,
  now = new Date(),
): number {
  const weeks = new Set<number>()
  for (const iso of completedAt) {
    if (!iso) continue
    const t = new Date(iso)
    if (Number.isNaN(t.getTime())) continue
    weeks.add(startOfWeek(t))
  }
  const thisWeek = startOfWeek(now)
  let cursor = weeks.has(thisWeek) ? thisWeek : previousWeek(thisWeek)
  if (!weeks.has(cursor)) return 0
  let streak = 0
  while (weeks.has(cursor) && streak < 520) {
    streak += 1
    cursor = previousWeek(cursor)
  }
  return streak
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function countCompletedSince(
  missions: Array<{ status: string; completed_at: string | null }>,
  since: Date,
): number {
  const t = since.getTime()
  return missions.filter((m) => {
    if (m.status !== 'completed' || !m.completed_at) return false
    const done = new Date(m.completed_at).getTime()
    return !Number.isNaN(done) && done >= t
  }).length
}

export function sevenDaysAgo(now = new Date()): Date {
  return new Date(now.getTime() - WEEK_MS)
}

/** ~111 m grid. Two check-ins on the same block count as one place. */
export function placeKey(lat: number, lng: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}`
}

export function placesVisited(
  missions: Array<{ status: string; lat: number; lng: number }>,
): number {
  const keys = new Set<string>()
  for (const m of missions) {
    if (m.status !== 'completed') continue
    if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) continue
    keys.add(placeKey(m.lat, m.lng))
  }
  return keys.size
}

/** After 11pm through 3:59am local time. */
export function isMidnightRun(iso: string | null | undefined): boolean {
  if (!iso) return false
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return false
  const hour = d.getHours()
  return hour >= 23 || hour < 4
}

export interface AchievementDef {
  key: string
  name: string
  detail: string
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: 'first_heist', name: 'First Heist', detail: 'Complete a mission together.' },
  { key: 'midnight_run', name: 'Midnight Run', detail: 'Finish a mission after 11pm.' },
  { key: 'globe_trotters', name: 'Globe Trotters', detail: 'Complete missions in 10 different places.' },
  { key: 'heat_wave', name: 'Heat Wave', detail: 'Hold a four-week heat streak.' },
  { key: 'most_wanted', name: 'Most Wanted', detail: 'Reach wanted level 5.' },
  { key: 'sugar_syndicate', name: 'Sugar Syndicate', detail: 'Complete three food runs.' },
  { key: 'inside_job', name: 'Inside Job', detail: 'Check in a bucket-list pin together.' },
  { key: 'the_reveal', name: 'The Reveal', detail: 'Blow the cover on a secret mission.' },
]

export interface AchievementMission {
  status: string
  category: string
  completed_at: string | null
  lat: number
  lng: number
  checked_in?: boolean
  is_secret?: boolean
  revealed_at?: string | null
}

export function earnedAchievementKeys(
  missions: AchievementMission[],
  now = new Date(),
): string[] {
  const completed = missions.filter((m) => m.status === 'completed')
  const keys: string[] = []
  if (completed.length >= 1) keys.push('first_heist')
  if (completed.some((m) => isMidnightRun(m.completed_at))) keys.push('midnight_run')
  if (placesVisited(missions) >= 10) keys.push('globe_trotters')
  if (heatStreak(completed.map((m) => m.completed_at), now) >= 4) keys.push('heat_wave')
  const recent = countCompletedSince(missions, sevenDaysAgo(now))
  if (wantedLevel(recent) >= 5) keys.push('most_wanted')
  if (completed.filter((m) => m.category === 'food_run').length >= 3) keys.push('sugar_syndicate')
  if (
    missions.some(
      (m) => m.category === 'bucket_list' && (m.checked_in || m.status === 'completed'),
    )
  ) {
    keys.push('inside_job')
  }
  if (missions.some((m) => m.is_secret && m.revealed_at)) keys.push('the_reveal')
  return keys
}

export const CATEGORY_XP: Record<MissionCategory, number> = {
  date_night: 120,
  adventure: 150,
  food_run: 80,
  memory: 100,
  surprise: 180,
  bucket_list: 200,
}

export const RELATIONSHIP_LABEL: Record<RelationshipStatus, string> = {
  dating: 'Dating',
  engaged: 'Engaged',
  married: 'Married',
  complicated: "It's Complicated",
}

export const RELATIONSHIP_ORDER: RelationshipStatus[] = [
  'dating',
  'engaged',
  'married',
  'complicated',
]

export function daysTogether(anniversary: string | null, now = new Date()): number | null {
  if (!anniversary) return null
  const start = new Date(anniversary.length === 10 ? `${anniversary}T00:00:00` : anniversary)
  if (Number.isNaN(start.getTime())) return null
  const diff = now.getTime() - start.getTime()
  return Math.max(0, Math.floor(diff / (24 * 60 * 60 * 1000)))
}

export function presentMission(mission: MissionView | Omit<MissionView, 'redacted'>, viewerId: string): MissionView {
  const redacted =
    mission.is_secret && mission.revealed_at == null && mission.created_by !== viewerId
  if (!redacted) return { ...mission, redacted: false }
  return {
    ...mission,
    title: '???',
    description: '',
    photo_url: null,
    xp_reward: 0,
    scheduled_at: null,
    redacted: true,
  }
}

export function isBucketUnlocked(
  mission: { category: string; checked_in: boolean; status: string; lat: number; lng: number },
  self: LatLng | null,
  partner: LatLng | null,
): boolean {
  if (mission.category !== 'bucket_list') return true
  if (mission.checked_in) return true
  if (mission.status === 'completed' || mission.status === 'in_progress') return true
  return bothWithin({ lat: mission.lat, lng: mission.lng }, self, partner, 100)
}

/** Avatars are an allowlist so map pins never inject markup. */
export const AVATARS = [
  '🦊', '🐺', '🐱', '🦉', '🕶️', '💄', '🌹', '🌙',
  '⚡', '💎', '🎭', '🃏', '🔥', '🎲', '🗝️', '🌃',
  '🍸', '🎷', '🦋', '👑', '💜', '🖤', '🌟', '🎯',
] as const

export function safeAvatar(avatar: string | null | undefined): string {
  if (avatar && (AVATARS as readonly string[]).includes(avatar)) return avatar
  return '🕶️'
}

export function cleanCodename(input: string): string {
  return input.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16)
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

export function sanitizePhotoUrl(url: string | null | undefined): string | null {
  if (!url) return null
  if (
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/png;base64,') ||
    url.startsWith('data:image/webp;base64,')
  ) {
    return url.length <= 600_000 ? url : null
  }
  if (url.startsWith('sb:mission-photos/')) return url
  if (url.startsWith('https://')) {
    try {
      const parsed = new URL(url)
      return parsed.protocol === 'https:' ? parsed.toString() : null
    } catch {
      return null
    }
  }
  return null
}

export function clampXp(value: number): number {
  if (!Number.isFinite(value)) return 100
  return Math.max(20, Math.min(500, Math.round(value)))
}
