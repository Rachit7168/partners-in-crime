import { describe, expect, it } from 'vitest'
import {
  bothWithin,
  distanceMeters,
  formatDistance,
  formatKm,
  orbitPoint,
  togetherDelta,
  DEMO_CITY,
} from './geo'

describe('distance', () => {
  it('is zero at a point and about 111 km per latitude degree', () => {
    expect(distanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0)
    const oneDegree = distanceMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })
    expect(oneDegree).toBeGreaterThan(110_000)
    expect(oneDegree).toBeLessThan(112_000)
  })

  it('formats meters and kilometers', () => {
    expect(formatDistance(240)).toBe('240 m')
    expect(formatDistance(2400)).toBe('2.4 km')
    expect(formatDistance(12_400)).toBe('12 km')
    expect(formatKm(18_600)).toBe('18.6 km')
  })

  it('checks a 100 m bubble around a pin', () => {
    const pin = { lat: 38.71, lng: -9.14 }
    const close = { lat: 38.7104, lng: -9.14 }
    const far = { lat: 38.7125, lng: -9.14 }
    expect(distanceMeters(pin, close)).toBeLessThan(100)
    expect(distanceMeters(pin, far)).toBeGreaterThan(100)
    expect(bothWithin(pin, close, close, 100)).toBe(true)
    expect(bothWithin(pin, close, far, 100)).toBe(false)
  })
})

describe('distance together', () => {
  const partner = { lat: 38.71, lng: -9.14 }

  it('adds a step taken beside your partner and ignores teleports', () => {
    const previous = { lat: 38.7102, lng: -9.14 }
    const next = { lat: 38.7105, lng: -9.1403 }
    const moved = togetherDelta(previous, next, partner)
    expect(moved).toBeGreaterThan(5)
    expect(moved).toBeLessThan(200)

    const acrossTown = togetherDelta(previous, { lat: 38.75, lng: -9.2 }, partner)
    expect(acrossTown).toBe(0)
    expect(togetherDelta(null, next, partner)).toBe(0)
    expect(togetherDelta(previous, next, null)).toBe(0)
  })

  it('keeps the demo partner on a short loop around the sample city', () => {
    const a = orbitPoint(0, DEMO_CITY)
    const b = orbitPoint(90_000 / 4, DEMO_CITY)
    expect(distanceMeters(DEMO_CITY, a)).toBeGreaterThan(200)
    expect(distanceMeters(DEMO_CITY, a)).toBeLessThan(800)
    expect(distanceMeters(a, b)).toBeGreaterThan(50)
  })
})
