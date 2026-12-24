import { create } from 'zustand'
import {
  addNotice,
  addTogetherDistance,
  createCrew,
  createMission,
  completeMission,
  checkInMission,
  dismissNotice,
  emptyDb,
  failMission,
  joinCrew,
  loadDb,
  markNoticesRead,
  projectCrew,
  retryMission,
  revealMission,
  saveDb,
  setAnniversary,
  setDark,
  setIdentity,
  setRelationship,
  setSharing,
  signInUser,
  signOutUser,
  signUpUser,
  startMission,
  swapSession,
  syncAchievements,
  upsertLocation,
  hashPassword,
  type CrewProjection,
} from '../lib/demoDb'
import { distanceMeters, togetherDelta, type LatLng } from '../lib/geo'
import { clampXp, isBucketUnlocked, levelFromXp } from '../lib/game'
import { inviteCode, normalizeCode } from '../lib/format'
import {
  liveCreateCrew,
  liveCreateMission,
  liveDeleteLocation,
  liveJoinCrew,
  livePatchCrew,
  livePatchMember,
  livePublishLocation,
  liveSaveIdentity,
  liveSignIn,
  liveSignOut,
  liveSignUp,
  liveSyncAchievements,
  liveUpdateMission,
  pullSnapshot,
  subscribeCrew,
} from '../lib/liveApi'
import { CREW_ID, openSampleCrew } from '../lib/seed'
import { supabase, supabaseConfigured } from '../lib/supabaseClient'
import type {
  DemoDatabase,
  MissionDraft,
  MissionView,
  Notice,
  RelationshipStatus,
  ReplayState,
  TabId,
} from '../lib/types'

const DEVICE_KEY = 'partners-in-crime.device-opt-in'

export interface Toast {
  id: number
  text: string
}

interface AppState extends CrewProjection {
  mode: 'demo' | 'live'
  ready: boolean
  error: string | null
  geoError: string | null
  db: DemoDatabase | null
  tab: TabId
  selectedMissionId: string | null
  composer: LatLng | null
  replay: ReplayState | null
  celebrate: number
  toast: Toast | null
  sim: LatLng | null
  privateFix: LatLng | null
  deviceOptIn: boolean
  nearbyLatched: boolean
  busy: boolean
  boot: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signUp: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signOut: () => Promise<void>
  enterDemo: () => Promise<{ ok: boolean; error?: string }>
  saveIdentity: (codename: string, avatar: string) => Promise<{ ok: boolean; error?: string }>
  createNewCrew: () => Promise<{ ok: boolean; error?: string }>
  joinWithCode: (code: string) => Promise<{ ok: boolean; error?: string }>
  updateRelationship: (status: RelationshipStatus) => Promise<{ ok: boolean; error?: string }>
  updateAnniversary: (date: string | null) => Promise<{ ok: boolean; error?: string }>
  enableDevice: () => Promise<{ ok: boolean; error?: string }>
  stopSharing: () => Promise<{ ok: boolean; error?: string }>
  goDark: (dark: boolean) => Promise<{ ok: boolean; error?: string }>
  noteFix: (fix: LatLng) => void
  setSim: (sim: LatLng | null) => void
  setGeoError: (message: string | null) => void
  openTab: (tab: TabId) => void
  selectMission: (id: string | null) => void
  openComposer: (pin: LatLng | null) => void
  saveMission: (draft: MissionDraft) => Promise<{ ok: boolean; error?: string }>
  beginMission: (id: string) => Promise<{ ok: boolean; error?: string }>
  finishMission: (id: string) => Promise<{ ok: boolean; error?: string }>
  skipMission: (id: string) => Promise<{ ok: boolean; error?: string }>
  retryJob: (id: string) => Promise<{ ok: boolean; error?: string }>
  blowCover: (id: string) => Promise<{ ok: boolean; error?: string }>
  checkIn: (id: string) => Promise<{ ok: boolean; error?: string }>
  markRead: () => void
  dismiss: (id: string) => void
  pingNearby: () => void
  swapHeadset: () => Promise<{ ok: boolean; error?: string }>
  resetDemo: () => Promise<void>
  startReplay: () => { ok: boolean; error?: string }
  setReplayPlaying: (playing: boolean) => void
  stepReplay: (direction: 1 | -1) => void
  stopReplay: () => void
  dismissToast: () => void
}

const blank: CrewProjection = {
  userId: '',
  email: null,
  profile: null,
  partner: null,
  crew: null,
  meMember: null,
  partnerMember: null,
  myPin: null,
  partnerPin: null,
  missions: [],
  achievements: [],
  notifications: [],
  unread: 0,
}

let booted = false
let stopLive: (() => void) | null = null
let listenedCrew: string | null = null
let livePrimed = false
let muteId: string | null = null
let authBound = false

function deviceOptInStored(): boolean {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem(DEVICE_KEY) === '1'
}

function persistDevice(on: boolean) {
  if (typeof localStorage === 'undefined') return
  if (on) localStorage.setItem(DEVICE_KEY, '1')
  else localStorage.removeItem(DEVICE_KEY)
}

function blankSession(): Pick<AppState, keyof CrewProjection> {
  return { ...blank, userId: '' }
}

function diffNotices(
  prev: MissionView[],
  next: MissionView[],
  userId: string,
  crewId: string,
  existing: Notice[],
): Notice[] {
  if (!livePrimed) return existing
  const prevById = new Map(prev.map((m) => [m.id, m]))
  const created: Notice[] = []
  const now = new Date().toISOString()
  for (const mission of next) {
    if (mission.id === muteId) continue
    const old = prevById.get(mission.id)
    if (!old && mission.created_by !== userId) {
      created.push({
        id: crypto.randomUUID(),
        crew_id: crewId,
        for_user_id: userId,
        kind: 'mission_created',
        title: 'Your partner dropped a pin',
        body: mission.redacted ? 'A classified mark appeared on the map.' : mission.title,
        created_at: now,
        read: false,
        dismissed: false,
      })
    } else if (old && old.status !== 'completed' && mission.status === 'completed') {
      created.push({
        id: crypto.randomUUID(),
        crew_id: crewId,
        for_user_id: userId,
        kind: 'mission_completed',
        title: 'Your partner closed a job',
        body: mission.redacted ? 'A classified mission was completed.' : mission.title,
        created_at: now,
        read: false,
        dismissed: false,
      })
    }
  }
  return [...created, ...existing].slice(0, 40)
}

export const useAppStore = create<AppState>((set, get) => {
  function applyDemo(db: DemoDatabase) {
    const synced = syncAchievements(db)
    const stored = synced === db ? db : synced
    saveDb(stored)
    const { sim, privateFix } = get()
    if (!stored.sessionUserId) {
      set({ db: stored, ...blankSession(), mode: 'demo' })
      return
    }
    const view = projectCrew(stored, stored.sessionUserId, { sim, privateFix })
    set({ db: stored, ...view, mode: 'demo' })
  }

  function toast(text: string, celebrate = false) {
    set({
      toast: { id: Date.now(), text },
      celebrate: celebrate ? get().celebrate + 1 : get().celebrate,
    })
  }

  function pins() {
    const { myPin, partnerPin } = get()
    return { self: myPin, partner: partnerPin }
  }

  async function refreshLive() {
    const { userId, privateFix, notifications, missions } = get()
    if (!userId) return { ok: false as const, error: 'Sign in first.' }
    const snap = await pullSnapshot(userId, privateFix)
    if (!snap.ok) {
      set({ error: snap.error })
      return snap
    }
    const crewId = snap.data.crew?.id ?? null
    const notices = crewId
      ? diffNotices(missions, snap.data.missions, userId, crewId, notifications)
      : notifications
    livePrimed = true
    muteId = null
    set({
      ...snap.data,
      notifications: notices,
      unread: notices.filter((n) => !n.read && !n.dismissed).length,
      error: null,
      mode: 'live',
    })
    if (crewId && crewId !== listenedCrew) {
      stopLive?.()
      listenedCrew = crewId
      stopLive = subscribeCrew(crewId, () => {
        void refreshLive()
      })
    }
    if (crewId) void liveSyncAchievements(crewId, snap.data.missions)
    return { ok: true as const }
  }

  function bindAuth() {
    if (!supabase || authBound) return
    authBound = true
    supabase.auth.onAuthStateChange((event, session) => {
      setTimeout(() => {
        if (event === 'SIGNED_OUT') {
          stopLive?.()
          stopLive = null
          listenedCrew = null
          livePrimed = false
          set({ ...blankSession(), db: null, privateFix: null, sim: null })
        } else if (event === 'SIGNED_IN' && session?.user && get().ready) {
          set({ userId: session.user.id, email: session.user.email ?? null })
          void refreshLive()
        }
      }, 0)
    })
  }

  return {
    ...blank,
    mode: supabaseConfigured ? 'live' : 'demo',
    ready: false,
    error: null,
    geoError: null,
    db: null,
    tab: 'map',
    selectedMissionId: null,
    composer: null,
    replay: null,
    celebrate: 0,
    toast: null,
    sim: null,
    privateFix: null,
    deviceOptIn: false,
    nearbyLatched: false,
    busy: false,

    boot: async () => {
      if (booted) return
      booted = true
      const opted = deviceOptInStored()
      try {
      if (!supabaseConfigured || !supabase) {
        const db = syncAchievements(loadDb() ?? emptyDb())
        set({ deviceOptIn: opted, mode: 'demo' })
        applyDemo(db)
        set({ ready: true })
        return
      }
      bindAuth()
      const { data, error } = await supabase.auth.getSession()
      if (error) {
        set({ ready: true, mode: 'live', error: error.message, deviceOptIn: opted })
        return
      }
      const session = data.session
      if (!session?.user) {
        set({ ready: true, mode: 'live', deviceOptIn: opted, ...blankSession() })
        return
      }
      set({
        mode: 'live',
        userId: session.user.id,
        email: session.user.email ?? null,
        deviceOptIn: opted,
      })
      await refreshLive()
      set({ ready: true })
      } catch (err) {
        set({
          ready: true,
          error: err instanceof Error ? err.message : 'Could not open the city.',
        })
      }
    },

    signIn: async (email, password) => {
      if (get().mode === 'live') {
        const res = await liveSignIn(email, password)
        if (!res.ok) return res
        set({ userId: res.userId, email: res.email })
        const pulled = await refreshLive()
        return pulled.ok ? { ok: true } : pulled
      }
      const db = get().db ?? emptyDb()
      const passwordHash = await hashPassword(email, password)
      const res = signInUser(db, email, passwordHash)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    signUp: async (email, password) => {
      if (password.length < 6) return { ok: false, error: 'Use at least 6 characters.' }
      if (get().mode === 'live') {
        const res = await liveSignUp(email, password)
        if (!res.ok) return res
        set({ userId: res.userId, email: res.email })
        const pulled = await refreshLive()
        return pulled.ok ? { ok: true } : pulled
      }
      const db = get().db ?? emptyDb()
      const passwordHash = await hashPassword(email, password)
      const res = signUpUser(db, email, passwordHash)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    signOut: async () => {
      if (get().mode === 'live') {
        await liveSignOut()
        return
      }
      const db = get().db
      if (!db) return
      applyDemo(signOutUser(db))
      set({ privateFix: null, sim: null, deviceOptIn: false, tab: 'map' })
      persistDevice(false)
    },

    enterDemo: async () => {
      const result = await openSampleCrew(get().db ?? emptyDb())
      if (!result.ok) return result
      set({ privateFix: null, sim: null, deviceOptIn: false, tab: 'map', selectedMissionId: null, composer: null, replay: null, nearbyLatched: false })
      persistDevice(false)
      applyDemo(result.data)
      set({ ready: true, mode: 'demo' })
      return { ok: true }
    },

    saveIdentity: async (codename, avatar) => {
      const { mode, userId } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      if (mode === 'live') {
        const res = await liveSaveIdentity(userId, codename.trim(), avatar)
        if (!res.ok) return res
        await refreshLive()
        return { ok: true }
      }
      const db = get().db
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = setIdentity(db, userId, codename, avatar)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    createNewCrew: async () => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      const code = inviteCode()
      if (mode === 'live') {
        const res = await liveCreateCrew(code)
        if (!res.ok) return res
        await refreshLive()
        toast(`Crew code ${code}`)
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = createCrew(db, userId, code)
      if (!res.ok) return res
      applyDemo(res.data)
      toast(`Crew code ${code}`)
      return { ok: true }
    },

    joinWithCode: async (raw) => {
      const code = normalizeCode(raw)
      if (code.length !== 6) return { ok: false, error: 'Invite codes are 6 characters.' }
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      if (mode === 'live') {
        const res = await liveJoinCrew(code)
        if (!res.ok) return res
        await refreshLive()
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = joinCrew(db, userId, code)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    updateRelationship: async (status) => {
      const { mode, userId, db, crew } = get()
      if (!userId || !crew) return { ok: false, error: 'Join a crew first.' }
      if (mode === 'live') {
        const res = await livePatchCrew(crew.id, { relationship_status: status })
        if (!res.ok) return res
        await refreshLive()
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = setRelationship(db, userId, status)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    updateAnniversary: async (date) => {
      const { mode, userId, db, crew } = get()
      if (!userId || !crew) return { ok: false, error: 'Join a crew first.' }
      if (mode === 'live') {
        const res = await livePatchCrew(crew.id, { anniversary_date: date })
        if (!res.ok) return res
        await refreshLive()
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = setAnniversary(db, userId, date)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    enableDevice: async () => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      persistDevice(true)
      set({ deviceOptIn: true, geoError: null })
      if (mode === 'live') {
        const shared = await livePatchMember(userId, { sharing_location: true, is_dark: false })
        if (!shared.ok) return shared
        await refreshLive()
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      applyDemo(setDark(setSharing(db, userId, true), userId, false))
      return { ok: true }
    },

    stopSharing: async () => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      persistDevice(false)
      set({ deviceOptIn: false, privateFix: null })
      if (mode === 'live') {
        const shared = await livePatchMember(userId, { sharing_location: false, is_dark: false })
        if (!shared.ok) return shared
        await liveDeleteLocation(userId)
        await refreshLive()
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      applyDemo(setSharing(db, userId, false))
      return { ok: true }
    },

    goDark: async (dark) => {
      const { mode, userId, db, meMember } = get()
      if (!userId || !meMember) return { ok: false, error: 'Join a crew first.' }
      if (dark && !meMember.sharing_location) {
        return { ok: false, error: 'You are not sharing a pin yet.' }
      }
      if (mode === 'live') {
        const res = await livePatchMember(userId, { is_dark: dark })
        if (!res.ok) return res
        if (dark) await liveDeleteLocation(userId)
        await refreshLive()
        toast(dark ? 'You went dark.' : 'Your pin is live again.')
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      applyDemo(setDark(db, userId, dark))
      toast(dark ? 'You went dark.' : 'Your pin is live again.')
      return { ok: true }
    },

    noteFix: (fix) => {
      const { mode, userId, db, meMember, deviceOptIn, partnerPin, myPin, crew, privateFix } = get()
      if (!deviceOptIn || !userId) return
      if (privateFix && distanceMeters(privateFix, fix) < 12) return
      set({ privateFix: fix, geoError: null, myPin: fix })
      const sharing = Boolean(meMember?.sharing_location && !meMember.is_dark)
      if (!sharing) return
      const delta = togetherDelta(myPin, fix, partnerPin)
      if (mode === 'demo' && db) {
        let next = upsertLocation(db, userId, fix)
        if (delta > 0) next = addTogetherDistance(next, userId, delta)
        applyDemo(next)
        return
      }
      void livePublishLocation(userId, fix).then((res) => {
        if (!res.ok) set({ geoError: res.error })
      })
      if (delta > 0 && crew) {
        const next = crew.distance_together_m + delta
        set({ crew: { ...crew, distance_together_m: next } })
        void livePatchCrew(crew.id, { distance_together_m: next })
      }
    },

    setSim: (sim) => {
      const { mode, db, userId, privateFix } = get()
      if (mode !== 'demo' || !db || !userId) {
        set({ sim })
        return
      }
      const view = projectCrew(db, userId, { sim, privateFix })
      set({ sim, partnerPin: view.partnerPin })
    },

    setGeoError: (geoError) => set({ geoError }),

    openTab: (tab) => set({ tab, composer: tab === 'map' ? get().composer : null }),

    selectMission: (selectedMissionId) =>
      set({ selectedMissionId, composer: null, tab: 'map' }),

    openComposer: (composer) => set({ composer, selectedMissionId: null }),

    saveMission: async (draft) => {
      const { mode, userId, db, crew } = get()
      if (!userId || !crew) return { ok: false, error: 'Join a crew first.' }
      const clean: MissionDraft = { ...draft, xp_reward: clampXp(draft.xp_reward), title: draft.title.trim() }
      if (clean.title.length < 2) return { ok: false, error: 'Give the mission a title.' }
      if (mode === 'live') {
        const res = await liveCreateMission(userId, crew.id, clean)
        if (!res.ok) return res
        await refreshLive()
        set({ composer: null })
        toast(res.photoSkipped ? 'Pin dropped. The photo did not upload.' : 'Pin dropped.')
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = createMission(db, userId, clean)
      if (!res.ok) return res
      applyDemo(res.data)
      set({ composer: null })
      toast('Pin dropped.')
      return { ok: true }
    },

    beginMission: async (id) => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      const mission = get().missions.find((m) => m.id === id)
      if (!mission) return { ok: false, error: 'That mission is gone.' }
      if (mission.redacted) return { ok: false, error: 'This one is still classified.' }
      if (mission.status !== 'planned') return { ok: false, error: 'Only a planned mission can start.' }
      if (!isBucketUnlocked(mission, get().myPin, get().partnerPin)) {
        return { ok: false, error: 'Bucket-list pins open when you are both within 100 m, or after a check-in.' }
      }
      if (mode === 'live') {
        const res = await liveUpdateMission(id, { status: 'in_progress' })
        if (!res.ok) return res
        muteId = id
        await refreshLive()
        toast('Mission is live.')
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = startMission(db, id, userId, pins())
      if (!res.ok) return res
      applyDemo(res.data)
      toast('Mission is live.')
      return { ok: true }
    },

    finishMission: async (id) => {
      const { mode, userId, db, crew } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      const mission = get().missions.find((m) => m.id === id)
      if (!mission) return { ok: false, error: 'That mission is gone.' }
      if (mission.redacted) return { ok: false, error: 'This one is still classified.' }
      if (mission.status !== 'in_progress') return { ok: false, error: 'Start the mission before you close it.' }
      const before = crew ? levelFromXp(crew.xp) : 1
      if (mode === 'live') {
        const res = await liveUpdateMission(id, {
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        if (!res.ok) return res
        muteId = id
        await refreshLive()
        const after = get().crew ? levelFromXp(get().crew!.xp) : before
        toast(after > before ? `Job closed. Level ${after}.` : 'Job closed.', true)
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = completeMission(db, id, userId)
      if (!res.ok) return res
      applyDemo(res.data)
      const after = get().crew ? levelFromXp(get().crew!.xp) : before
      toast(after > before ? `Job closed. Level ${after}.` : 'Job closed.', true)
      return { ok: true }
    },

    skipMission: async (id) => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      if (mode === 'live') {
        const res = await liveUpdateMission(id, { status: 'failed', completed_at: null })
        if (!res.ok) return res
        muteId = id
        await refreshLive()
        toast('Marked as skipped.')
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = failMission(db, id, userId)
      if (!res.ok) return res
      applyDemo(res.data)
      toast('Marked as skipped.')
      return { ok: true }
    },

    retryJob: async (id) => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      if (mode === 'live') {
        const res = await liveUpdateMission(id, { status: 'planned', completed_at: null })
        if (!res.ok) return res
        await refreshLive()
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = retryMission(db, id, userId)
      if (!res.ok) return res
      applyDemo(res.data)
      return { ok: true }
    },

    blowCover: async (id) => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      if (mode === 'live') {
        const res = await liveUpdateMission(id, { revealed_at: new Date().toISOString() })
        if (!res.ok) return res
        muteId = id
        await refreshLive()
        toast('Cover blown.')
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = revealMission(db, id, userId)
      if (!res.ok) return res
      applyDemo(res.data)
      toast('Cover blown.')
      return { ok: true }
    },

    checkIn: async (id) => {
      const { mode, userId, db } = get()
      if (!userId) return { ok: false, error: 'Sign in first.' }
      if (mode === 'live') {
        const res = await liveUpdateMission(id, { checked_in: true })
        if (!res.ok) return res
        await refreshLive()
        toast('Checked in.')
        return { ok: true }
      }
      if (!db) return { ok: false, error: 'Demo data is missing.' }
      const res = checkInMission(db, id, userId)
      if (!res.ok) return res
      applyDemo(res.data)
      toast('Checked in.')
      return { ok: true }
    },

    markRead: () => {
      const { mode, db, userId, notifications } = get()
      if (mode === 'demo' && db && userId) {
        applyDemo(markNoticesRead(db, userId))
        return
      }
      const next = notifications.map((n) => ({ ...n, read: true }))
      set({ notifications: next, unread: 0 })
    },

    dismiss: (id) => {
      const { mode, db, userId, notifications } = get()
      if (mode === 'demo' && db && userId) {
        applyDemo(dismissNotice(db, userId, id))
        return
      }
      const next = notifications.map((n) => (n.id === id ? { ...n, dismissed: true, read: true } : n))
      set({
        notifications: next.filter((n) => !n.dismissed),
        unread: next.filter((n) => !n.read && !n.dismissed).length,
      })
    },

    pingNearby: () => {
      const { nearbyLatched, userId, crew, mode, db, partner } = get()
      if (nearbyLatched || !userId || !crew) return
      set({ nearbyLatched: true })
      const body = `${(partner?.codename || 'Your partner').toUpperCase()} is within 150 m.`
      if (mode === 'demo' && db) {
        applyDemo(
          addNotice(db, {
            crew_id: crew.id,
            for_user_id: userId,
            kind: 'partner_nearby',
            title: 'Partner nearby',
            body,
          }),
        )
        return
      }
      const notice: Notice = {
        id: crypto.randomUUID(),
        crew_id: crew.id,
        for_user_id: userId,
        kind: 'partner_nearby',
        title: 'Partner nearby',
        body,
        created_at: new Date().toISOString(),
        read: false,
        dismissed: false,
      }
      const notifications = [notice, ...get().notifications].slice(0, 40)
      set({ notifications, unread: notifications.filter((n) => !n.read).length })
    },

    swapHeadset: async () => {
      const { mode, db, userId } = get()
      if (mode !== 'demo' || !db || !userId || get().crew?.id !== CREW_ID) {
        return { ok: false, error: 'Headset swap is only for the sample crew.' }
      }
      const res = swapSession(db, userId)
      if (!res.ok) return res
      persistDevice(false)
      set({
        privateFix: null,
        deviceOptIn: false,
        sim: null,
        nearbyLatched: false,
        selectedMissionId: null,
        composer: null,
        replay: null,
      })
      applyDemo(res.data)
      const name = get().profile?.codename || 'your partner'
      toast(`Seeing the city as ${name}.`)
      return { ok: true }
    },

    resetDemo: async () => {
      const result = await openSampleCrew(get().db ?? emptyDb(), true)
      if (!result.ok) {
        toast(result.error)
        return
      }
      persistDevice(false)
      set({
        privateFix: null,
        sim: null,
        deviceOptIn: false,
        tab: 'map',
        selectedMissionId: null,
        composer: null,
        replay: null,
        nearbyLatched: false,
      })
      applyDemo(result.data)
      toast('Sample crew restored.')
    },

    startReplay: () => {
      const ids = get()
        .missions.filter((m) => m.status === 'completed')
        .sort((a, b) => (a.completed_at || '').localeCompare(b.completed_at || ''))
        .map((m) => m.id)
      if (ids.length === 0) return { ok: false, error: 'No completed missions to replay yet.' }
      set({
        replay: { ids, index: 0, playing: true },
        tab: 'map',
        selectedMissionId: ids[0],
        composer: null,
      })
      return { ok: true }
    },

    setReplayPlaying: (playing) => {
      const replay = get().replay
      if (!replay) return
      set({ replay: { ...replay, playing } })
    },

    stepReplay: (direction) => {
      const replay = get().replay
      if (!replay) return
      const index = Math.min(replay.ids.length - 1, Math.max(0, replay.index + direction))
      const done = direction > 0 && replay.index >= replay.ids.length - 1
      set({
        replay: { ...replay, index, playing: done ? false : replay.playing },
        selectedMissionId: replay.ids[index],
      })
    },

    stopReplay: () => set({ replay: null }),

    dismissToast: () => set({ toast: null }),
  }
})

/** The map hook clears the nearby latch once you drift apart. */
export function setNearbyLatched(latched: boolean) {
  useAppStore.setState({ nearbyLatched: latched })
}
