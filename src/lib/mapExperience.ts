import { CATEGORIES } from './catalog'
import { distanceMeters, type LatLng } from './geo'
import type { MissionCategory, MissionStatus, MissionView } from './types'

export type MapCategory = MissionCategory | 'all' | 'classified'
export type MapStatus = MissionStatus | 'all'
export type MapTheme = 'night' | 'day'

export interface MapFilters {
  query: string
  category: MapCategory
  status: MapStatus
}

/** Work only with the viewer's projected data. Never infer the category of a locked mission. */
export function filterMapMissions(missions: MissionView[], filters: MapFilters): MissionView[] {
  const query = filters.query.trim().toLocaleLowerCase()
  return missions.filter((mission) => {
    if (filters.status !== 'all' && mission.status !== filters.status) return false
    if (filters.category === 'classified' && !mission.redacted) return false
    if (filters.category !== 'all' && filters.category !== 'classified' &&
      (mission.redacted || mission.category !== filters.category)) return false
    if (!query) return true
    const haystack = mission.redacted
      ? '??? classified locked'
      : `${mission.title} ${mission.description} ${CATEGORIES[mission.category].label}`
    return haystack.toLocaleLowerCase().includes(query)
  })
}

/** Active pins first, then the next planned date. Completed/failed pins stay available in the archive. */
export function sortMapMissions(missions: MissionView[]): MissionView[] {
  const order: Record<MissionStatus, number> = { in_progress: 0, planned: 1, completed: 2, failed: 3 }
  return [...missions].sort((a, b) => {
    const delta = order[a.status] - order[b.status]
    if (delta) return delta
    if (a.status === 'planned') {
      const scheduled = (a.scheduled_at ?? '9999').localeCompare(b.scheduled_at ?? '9999')
      if (scheduled) return scheduled
    }
    return b.created_at.localeCompare(a.created_at)
  })
}

/** Suggestions are only for visible, non-secret, actionable pins; never expose a surprise. */
export function nextDateIdea(missions: MissionView[], self: LatLng | null): MissionView | null {
  const candidates = sortMapMissions(missions.filter((mission) => mission.status === 'planned' && !mission.redacted && (!mission.is_secret || Boolean(mission.revealed_at))))
  if (!self) return candidates[0] ?? null
  return [...candidates].sort((a, b) => distanceMeters(self, a) - distanceMeters(self, b))[0] ?? null
}

/** Leaflet allows wrapped longitude. Store a canonical coordinate in the mission draft. */
export function canonicalPin(pin: LatLng): LatLng {
  return { lat: Math.max(-90, Math.min(90, pin.lat)), lng: ((pin.lng + 180) % 360 + 360) % 360 - 180 }
}
