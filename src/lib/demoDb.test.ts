import { describe, expect, it } from 'vitest'
import {
  completeMission,
  createCrew,
  createMission,
  emptyDb,
  joinCrew,
  projectCrew,
  setDark,
  setIdentity,
  setSharing,
  signUpUser,
  startMission,
  upsertLocation,
} from './demoDb'
import { buildSeed, openSampleCrew, CREW_ID, ROOK_ID, VELVET_ID } from './seed'
import { levelFromXp } from './game'

function player(name: string) {
  const signed = signUpUser(emptyDb(), `${name}@example.com`, 'hash')
  if (!signed.ok) throw new Error(signed.error)
  const named = setIdentity(signed.data, signed.data.sessionUserId!, name, '🦊')
  if (!named.ok) throw new Error(named.error)
  return named.data
}

describe('demo crew rules', () => {
  it('caps a crew at two and hides a dark partner', () => {
    let db = player('Rook')
    const rook = db.sessionUserId!
    const created = createCrew(db, rook, 'ABC123')
    if (!created.ok) throw new Error(created.error)
    db = created.data

    const velvetJoin = signUpUser(db, 'velvet@example.com', 'hash')
    if (!velvetJoin.ok) throw new Error(velvetJoin.error)
    db = velvetJoin.data
    const velvet = db.sessionUserId!
    const joined = joinCrew(db, velvet, 'ABC123')
    if (!joined.ok) throw new Error(joined.error)
    db = joined.data

    const third = signUpUser(db, 'third@example.com', 'hash')
    if (!third.ok) throw new Error(third.error)
    const rejected = joinCrew(third.data, third.data.sessionUserId!, 'ABC123')
    expect(rejected.ok).toBe(false)

    db = setSharing(setSharing(db, rook, true), velvet, true)
    db = {
      ...db,
      locations: [
        { user_id: rook, lat: 1, lng: 2, updated_at: new Date().toISOString() },
        { user_id: velvet, lat: 1.01, lng: 2, updated_at: new Date().toISOString() },
      ],
    }
    const before = projectCrew(db, rook, { sim: null, privateFix: null })
    expect(before.partnerPin).toEqual({ lat: 1.01, lng: 2 })

    db = setDark(db, velvet, true)
    const after = projectCrew(db, rook, {
      sim: { lat: 9, lng: 9 },
      privateFix: null,
    })
    expect(after.partnerPin).toBeNull()
    const asVelvet = projectCrew(db, velvet, { sim: null, privateFix: null })
    expect(asVelvet.myPin).toEqual({ lat: 1.01, lng: 2 })
  })

  it('awards xp once when a mission is completed and redacts secrets', async () => {
    const seeded = await buildSeed(new Date(2026, 11, 9, 15, 0, 0))
    const rook = seeded.sessionUserId!
    const view = projectCrew(seeded, rook, { sim: null, privateFix: null })
    const secret = view.missions.find((m) => m.is_secret)
    expect(secret?.redacted).toBe(true)
    expect(secret?.title).toBe('???')
    expect(view.missions).toHaveLength(6)
    expect(view.crew?.level).toBe(levelFromXp(250))
    expect(view.achievements.map((a) => a.key)).toEqual(
      expect.arrayContaining(['first_heist', 'midnight_run']),
    )

    const planned = view.missions.find((m) => m.title === 'Letter in the Alfama')!
    const started = startMission(seeded, planned.id, rook, { self: null, partner: null })
    if (!started.ok) throw new Error(started.error)
    const done = completeMission(started.data, planned.id, rook, new Date(2026, 11, 9, 16, 0, 0))
    if (!done.ok) throw new Error(done.error)
    const crew = done.data.crews[0]
    expect(crew.xp).toBe(250 + planned.xp_reward)
    expect(crew.level).toBe(levelFromXp(crew.xp))
    const again = completeMission(done.data, planned.id, rook)
    if (!again.ok) throw new Error(again.error)
    expect(again.data.crews[0].xp).toBe(crew.xp)

    const velvetNote = done.data.notifications.find(
      (n) => n.for_user_id !== rook && n.kind === 'mission_completed',
    )
    expect(velvetNote?.body).toBe('Letter in the Alfama')
  })

  it('does not let the partner start a classified pin', async () => {
    const seeded = await buildSeed()
    const secret = seeded.missions.find((m) => m.is_secret)!
    const attempt = startMission(seeded, secret.id, seeded.sessionUserId!, {
      self: { lat: secret.lat, lng: secret.lng },
      partner: { lat: secret.lat, lng: secret.lng },
    })
    expect(attempt.ok).toBe(false)
  })

  it('refuses a bucket start until both players are close', async () => {
    const seeded = await buildSeed()
    const bucket = seeded.missions.find((m) => m.category === 'bucket_list')!
    const rook = seeded.sessionUserId!
    const blocked = startMission(seeded, bucket.id, rook, {
      self: { lat: 38.7, lng: -9.14 },
      partner: { lat: 38.8, lng: -9.14 },
    })
    expect(blocked.ok).toBe(false)
    const opened = startMission(seeded, bucket.id, rook, {
      self: { lat: bucket.lat, lng: bucket.lng },
      partner: { lat: bucket.lat + 0.0002, lng: bucket.lng },
    })
    expect(opened.ok).toBe(true)
  })

  it('stores a new mission for the crew', () => {
    let db = player('Rook')
    const rook = db.sessionUserId!
    const crew = createCrew(db, rook, 'ZZZZZZ')
    if (!crew.ok) throw new Error(crew.error)
    db = crew.data
    const made = createMission(db, rook, {
      title: 'Night market',
      description: 'Share a plate.',
      category: 'food_run',
      lat: 10,
      lng: 20,
      scheduled_at: null,
      xp_reward: 80,
      is_secret: false,
      photo_url: 'javascript:alert(1)',
    })
    if (!made.ok) throw new Error(made.error)
    expect(made.data.missions[0]?.photo_url).toBeNull()
    expect(made.data.missions[0]?.title).toBe('Night market')
  })
})


describe('sample crew preservation and location provenance', () => {
  it('retains unrelated accounts and missions when opening or resetting the sample city', async () => {
    let db = player('Local')
    const local = db.sessionUserId!
    const crew = createCrew(db, local, 'LOCAL7')
    if (!crew.ok) throw new Error(crew.error)
    const mission = createMission(crew.data, local, {
      title: 'Local date', description: '', category: 'date_night', lat: 21, lng: 72,
      scheduled_at: null, xp_reward: 120, is_secret: false, photo_url: null,
    })
    if (!mission.ok) throw new Error(mission.error)
    const opened = await openSampleCrew(mission.data)
    if (!opened.ok) throw new Error(opened.error)
    db = opened.data
    expect(db.sessionUserId).toBe(ROOK_ID)
    expect(db.users.some((u) => u.id === local)).toBe(true)
    expect(db.missions.some((m) => m.title === 'Local date')).toBe(true)
    const sampleMission = createMission(db, ROOK_ID, {
      title: 'Saved sample date', description: '', category: 'date_night', lat: 38, lng: -9,
      scheduled_at: null, xp_reward: 120, is_secret: false, photo_url: null,
    })
    if (!sampleMission.ok) throw new Error(sampleMission.error)
    const reopened = await openSampleCrew({ ...sampleMission.data, sessionUserId: null })
    if (!reopened.ok) throw new Error(reopened.error)
    expect(reopened.data.missions.some((m) => m.title === 'Saved sample date')).toBe(true)
    const reset = await openSampleCrew(reopened.data, true)
    if (!reset.ok) throw new Error(reset.error)
    expect(reset.data.missions.some((m) => m.title === 'Saved sample date')).toBe(false)
    expect(reset.data.missions.some((m) => m.title === 'Local date')).toBe(true)
    expect(reset.data.missions.filter((m) => m.crew_id === CREW_ID)).toHaveLength(6)
  })

  it('animates seeded pins only, never a saved device coordinate', async () => {
    const seed = await buildSeed()
    const sim = { lat: 38.71, lng: -9.13 }
    expect(projectCrew(seed, ROOK_ID, { sim, privateFix: null }).partnerPin).toEqual(sim)
    const fix = { lat: 21.17, lng: 72.83 }
    const updated = upsertLocation(seed, VELVET_ID, fix)
    expect(projectCrew(updated, ROOK_ID, { sim, privateFix: null }).partnerPin).toEqual(fix)
    const legacy = { ...updated, locations: updated.locations.map((row) => ({ ...row, source: undefined })) }
    expect(projectCrew(legacy, ROOK_ID, { sim, privateFix: null }).partnerPin).toEqual(fix)
    const dark = setDark(updated, VELVET_ID, true)
    expect(projectCrew(dark, ROOK_ID, { sim, privateFix: null }).partnerPin).toBeNull()
    const off = setSharing(updated, VELVET_ID, false)
    expect(projectCrew(off, ROOK_ID, { sim, privateFix: null }).partnerPin).toBeNull()
  })
})
