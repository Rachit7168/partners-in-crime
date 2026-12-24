/** Shared shapes for Demo Mode and the Supabase schema. Field names match the SQL. */

export type RelationshipStatus = 'dating' | 'engaged' | 'married' | 'complicated'

export type MissionCategory =
  | 'date_night'
  | 'adventure'
  | 'food_run'
  | 'memory'
  | 'surprise'
  | 'bucket_list'

export type MissionStatus = 'planned' | 'in_progress' | 'completed' | 'failed'

export type NoticeKind = 'mission_created' | 'mission_completed' | 'partner_nearby'

export interface Profile {
  id: string
  codename: string | null
  avatar: string | null
  created_at: string
}

export interface Crew {
  id: string
  invite_code: string
  relationship_status: RelationshipStatus
  anniversary_date: string | null
  xp: number
  level: number
  /** Meters traveled while the two of you were within 500 m. */
  distance_together_m: number
  created_by: string
  created_at: string
}

export interface CrewMember {
  crew_id: string
  user_id: string
  /** Explicit opt-in. Location is never written until this is true. */
  sharing_location: boolean
  /** Instant hide. Partners must not receive this user's coordinates. */
  is_dark: boolean
  joined_at: string
}

export interface LocationFix {
  user_id: string
  lat: number
  lng: number
  updated_at: string
  /** Demo-only origin; unknown/legacy fixes are treated as device coordinates. */
  source?: 'sample' | 'device'
}

export interface Mission {
  id: string
  crew_id: string
  created_by: string
  title: string
  description: string
  category: MissionCategory
  status: MissionStatus
  lat: number
  lng: number
  scheduled_at: string | null
  xp_reward: number
  is_secret: boolean
  revealed_at: string | null
  photo_url: string | null
  checked_in: boolean
  completed_at: string | null
  created_at: string
}

/** What the current player is allowed to see. Secrets are stripped, not just styled. */
export interface MissionView extends Mission {
  redacted: boolean
}

export interface Achievement {
  id: string
  crew_id: string
  key: string
  unlocked_at: string
}

export interface Notice {
  id: string
  crew_id: string
  for_user_id: string
  kind: NoticeKind
  title: string
  body: string
  created_at: string
  read: boolean
  dismissed: boolean
}

export interface DemoUser {
  id: string
  email: string
  passwordHash: string
  created_at: string
}

export interface DemoDatabase {
  version: 1
  users: DemoUser[]
  sessionUserId: string | null
  profiles: Profile[]
  crews: Crew[]
  members: CrewMember[]
  locations: LocationFix[]
  missions: Mission[]
  achievements: Achievement[]
  notifications: Notice[]
}

export interface MissionDraft {
  title: string
  description: string
  category: MissionCategory
  lat: number
  lng: number
  scheduled_at: string | null
  xp_reward: number
  is_secret: boolean
  photo_url: string | null
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

export type TabId = 'map' | 'missions' | 'status' | 'settings'

export interface ReplayState {
  ids: string[]
  index: number
  playing: boolean
}
