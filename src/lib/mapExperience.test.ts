import { describe, expect, it } from 'vitest'
import { canonicalPin, filterMapMissions, nextDateIdea, sortMapMissions, type MapFilters } from './mapExperience'
import type { MissionView } from './types'

const mission = (overrides: Partial<MissionView> = {}): MissionView => ({
  id: 'a', crew_id: 'crew', created_by: 'a', title: 'Dinner', description: 'Pasta together',
  category: 'date_night', status: 'planned', lat: 10, lng: 10, scheduled_at: '2026-01-01',
  xp_reward: 100, is_secret: false, revealed_at: null, photo_url: null, checked_in: false,
  completed_at: null, created_at: '2025-01-01', redacted: false, ...overrides,
})
const filters: MapFilters = { query: '', status: 'all', category: 'all' }

describe('map experience', () => {
  const dinner = mission()
  const locked = mission({ id: 'b', title: '???', description: 'hidden metadata', category: 'surprise', redacted: true })
  const memory = mission({ id: 'c', title: 'Old memory', category: 'memory', status: 'completed' })
  const pins = [dinner, locked, memory]

  it('combines search, category and status and does not search private details', () => {
    expect(filterMapMissions(pins, { ...filters, query: '  PASTA  ', category: 'date_night', status: 'planned' })).toEqual([dinner])
    expect(filterMapMissions(pins, { ...filters, query: 'hidden metadata' })).toEqual([])
    expect(filterMapMissions(pins, { ...filters, category: 'surprise' })).toEqual([])
    expect(filterMapMissions(pins, { ...filters, category: 'classified' })).toEqual([locked])
    expect(filterMapMissions(pins, { ...filters, status: 'completed' })).toEqual([memory])
  })

  it('orders active missions first and does not mutate the input', () => {
    const active = mission({ id: 'd', status: 'in_progress' })
    const input = [memory, dinner, active]
    expect(sortMapMissions(input)).toEqual([active, dinner, memory])
    expect(input).toEqual([memory, dinner, active])
  })

  it('suggests a nearby visible planned date or falls back to the next scheduled mission', () => {
    const far = mission({ id: 'far', lat: 20, lng: 20, scheduled_at: '2025-12-31' })
    expect(nextDateIdea([dinner, far, locked, memory], { lat: 10, lng: 10 })).toEqual(dinner)
    expect(nextDateIdea([dinner, far, locked, memory], null)).toEqual(far)
    expect(nextDateIdea([locked, memory], null)).toBeNull()
  })

  it('normalizes wrapped coordinates around the antimeridian', () => {
    expect(canonicalPin({ lat: 45, lng: 189 })).toEqual({ lat: 45, lng: -171 })
    expect(canonicalPin({ lat: 45, lng: -189 })).toEqual({ lat: 45, lng: 171 })
  })
})
