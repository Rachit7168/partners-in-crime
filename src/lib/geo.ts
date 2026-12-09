/** Map math. Distances use the haversine formula on a spherical Earth. */

export interface LatLng {
  lat: number
  lng: number
}

/** Sample city for Demo Mode. Missions are original names pinned on real Lisbon streets. */
export const DEMO_CITY: LatLng = { lat: 38.7112, lng: -9.141 }
export const DEMO_CITY_NAME = 'Lisbon'

const EARTH_RADIUS_M = 6_371_000

export function distanceMeters(a: LatLng, b: LatLng): number {
  const φ1 = (a.lat * Math.PI) / 180
  const φ2 = (b.lat * Math.PI) / 180
  const Δφ = ((b.lat - a.lat) * Math.PI) / 180
  const Δλ = ((b.lng - a.lng) * Math.PI) / 180
  const sinΔφ = Math.sin(Δφ / 2)
  const sinΔλ = Math.sin(Δλ / 2)
  const h = sinΔφ * sinΔφ + Math.cos(φ1) * Math.cos(φ2) * sinΔλ * sinΔλ
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—'
  if (meters < 1000) return `${Math.round(meters)} m`
  const km = meters / 1000
  return `${km >= 10 ? km.toFixed(0) : km.toFixed(1)} km`
}

export function formatKm(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 km'
  const km = meters / 1000
  if (km < 100) return `${km.toFixed(1)} km`
  return `${Math.round(km)} km`
}

/** Bucket-list pins unlock when both partners are at least this close. */
export const TOGETHER_RADIUS_M = 100

/** "Partner is nearby" fires inside this radius and resets outside the clear radius. */
export const NEARBY_RADIUS_M = 150
export const NEARBY_CLEAR_M = 300

/** Distance walked while together counts only inside this bubble, so a cross-town teleport doesn't. */
export const TOGETHER_TRAVEL_M = 500

export function bothWithin(
  pin: LatLng,
  a: LatLng | null,
  b: LatLng | null,
  radiusM = TOGETHER_RADIUS_M,
): boolean {
  if (!a || !b) return false
  return distanceMeters(pin, a) <= radiusM && distanceMeters(pin, b) <= radiusM
}

/**
 * Meters the player just moved that should count as "distance together".
 * Counts only when at least one end of the step was near the partner, ignores jitter under 5 m
 * and jumps over 2 km (GPS glitches, city swaps).
 */
export function togetherDelta(
  previous: LatLng | null,
  next: LatLng,
  partner: LatLng | null,
): number {
  if (!previous || !partner) return 0
  const nearThen = distanceMeters(previous, partner) <= TOGETHER_TRAVEL_M
  const nearNow = distanceMeters(next, partner) <= TOGETHER_TRAVEL_M
  if (!nearThen && !nearNow) return 0
  const moved = distanceMeters(previous, next)
  if (moved < 5 || moved > 2000) return 0
  return moved
}

/** Demo partner orbits the sample neighborhood so the two pins stay on one screen. */
export function orbitPoint(nowMs: number, center: LatLng = DEMO_CITY): LatLng {
  const angle = (nowMs / 90_000) * Math.PI * 2
  return {
    lat: center.lat + Math.sin(angle) * 0.0032,
    lng: center.lng + Math.cos(angle) * 0.0042,
  }
}
