import { describe, expect, it } from 'vitest'
import {
  cleanCodename,
  daysTogether,
  earnedAchievementKeys,
  escapeHtml,
  heatStreak,
  isBucketUnlocked,
  isMidnightRun,
  levelFromXp,
  placesVisited,
  presentMission,
  sanitizePhotoUrl,
  wantedLevel,
  xpBar,
  xpToReach,
} from './game'
import type { Mission } from './types'

describe('xp and level', () => {
  it('uses the triangular curve shared with SQL', () => {
    expect(xpToReach(1)).toBe(0)
    expect(xpToReach(2)).toBe(100)
    expect(xpToReach(3)).toBe(300)
    expect(xpToReach(4)).toBe(600)
    expect(xpToReach(5)).toBe(1000)
  })

  it('maps xp onto levels and a fill ratio', () => {
    expect(levelFromXp(0)).toBe(1)
    expect(levelFromXp(99)).toBe(1)
    expect(levelFromXp(100)).toBe(2)
    expect(levelFromXp(299)).toBe(2)
    expect(levelFromXp(300)).toBe(3)
    const bar = xpBar(330)
    expect(bar.level).toBe(3)
    expect(bar.into).toBe(30)
    expect(bar.span).toBe(300)
    expect(bar.ratio).toBeCloseTo(0.1)
    expect(xpBar(250).level).toBe(2)
    expect(xpBar(250).into).toBe(150)
  })
})

describe('wanted level', () => {
  it('floors at one star and caps at five', () => {
    expect(wantedLevel(0)).toBe(1)
    expect(wantedLevel(1)).toBe(2)
    expect(wantedLevel(2)).toBe(3)
    expect(wantedLevel(3)).toBe(4)
    expect(wantedLevel(4)).toBe(5)
    expect(wantedLevel(12)).toBe(5)
  })
})

describe('heat streak', () => {
  const now = new Date(2026, 11, 9, 15, 0, 0)

  function atWeekOffset(weeksBack: number): string {
    const d = new Date(now.getTime())
    d.setDate(d.getDate() - weeksBack * 7)
    d.setHours(18, 0, 0, 0)
    return d.toISOString()
  }

  it('counts consecutive weeks and lets the current week stay open', () => {
    expect(heatStreak([], now)).toBe(0)
    expect(heatStreak([atWeekOffset(0)], now)).toBe(1)
    expect(heatStreak([atWeekOffset(1), atWeekOffset(2)], now)).toBe(2)
    expect(heatStreak([atWeekOffset(0), atWeekOffset(1), atWeekOffset(2)], now)).toBe(3)
  })

  it('breaks when a week was missed', () => {
    expect(heatStreak([atWeekOffset(2)], now)).toBe(0)
    expect(heatStreak([atWeekOffset(0), atWeekOffset(2)], now)).toBe(1)
  })
})

describe('midnight run', () => {
  it('counts 11pm through the small hours, not early evening', () => {
    expect(isMidnightRun(new Date(2026, 11, 8, 22, 59).toISOString())).toBe(false)
    expect(isMidnightRun(new Date(2026, 11, 8, 23, 0).toISOString())).toBe(true)
    expect(isMidnightRun(new Date(2026, 11, 8, 23, 42).toISOString())).toBe(true)
    expect(isMidnightRun(new Date(2026, 11, 9, 1, 15).toISOString())).toBe(true)
    expect(isMidnightRun(new Date(2026, 11, 9, 4, 0).toISOString())).toBe(false)
  })
})

describe('places and days', () => {
  it('collapses completions on the same block', () => {
    expect(
      placesVisited([
        { status: 'completed', lat: 38.7104, lng: -9.1444 },
        { status: 'completed', lat: 38.7102, lng: -9.1441 },
        { status: 'planned', lat: 10, lng: 10 },
        { status: 'completed', lat: 38.72, lng: -9.13 },
      ]),
    ).toBe(2)
  })

  it('counts whole days since the anniversary', () => {
    expect(daysTogether('2026-12-07', new Date(2026, 11, 9, 18, 0))).toBe(2)
    expect(daysTogether(null)).toBeNull()
  })
})

function mission(partial: Partial<Mission> & Pick<Mission, 'id'>): Mission {
  return {
    crew_id: 'c',
    created_by: 'a',
    title: 'Title',
    description: 'Secret details',
    category: 'surprise',
    status: 'planned',
    lat: 1,
    lng: 2,
    scheduled_at: '2026-12-01T20:00:00.000Z',
    xp_reward: 180,
    is_secret: false,
    revealed_at: null,
    photo_url: 'https://example.com/pic.jpg',
    checked_in: false,
    completed_at: null,
    created_at: '2026-12-01T00:00:00.000Z',
    ...partial,
  }
}

describe('secrets and bucket pins', () => {
  it('strips a secret from the partner until it is revealed', () => {
    const hidden = presentMission(
      mission({ id: '1', is_secret: true, created_by: 'velvet' }),
      'rook',
    )
    expect(hidden.redacted).toBe(true)
    expect(hidden.title).toBe('???')
    expect(hidden.description).toBe('')
    expect(hidden.photo_url).toBeNull()
    expect(hidden.xp_reward).toBe(0)
    expect(hidden.scheduled_at).toBeNull()

    const creator = presentMission(
      mission({ id: '1', is_secret: true, created_by: 'velvet' }),
      'velvet',
    )
    expect(creator.redacted).toBe(false)
    expect(creator.title).toBe('Title')

    const revealed = presentMission(
      mission({
        id: '1',
        is_secret: true,
        created_by: 'velvet',
        revealed_at: '2026-12-02T00:00:00.000Z',
      }),
      'rook',
    )
    expect(revealed.redacted).toBe(false)
    expect(revealed.description).toBe('Secret details')
  })

  it('unlocks a bucket pin at 100 m or by check-in', () => {
    const pin = {
      category: 'bucket_list',
      checked_in: false,
      status: 'planned',
      lat: 38.71,
      lng: -9.14,
    }
    const close = { lat: 38.7102, lng: -9.14 }
    const far = { lat: 38.713, lng: -9.14 }
    expect(isBucketUnlocked(pin, close, close)).toBe(true)
    expect(isBucketUnlocked(pin, close, far)).toBe(false)
    expect(isBucketUnlocked(pin, null, close)).toBe(false)
    expect(isBucketUnlocked({ ...pin, checked_in: true }, null, null)).toBe(true)
    expect(isBucketUnlocked({ ...pin, category: 'memory' }, null, null)).toBe(true)
  })
})

describe('achievements', () => {
  const now = new Date(2026, 11, 9, 15, 0, 0)

  it('awards the catalog from mission history', () => {
    const completedAt = new Date(2026, 11, 8, 23, 40).toISOString()
    const keys = earnedAchievementKeys(
      [
        {
          status: 'completed',
          category: 'food_run',
          completed_at: completedAt,
          lat: 1,
          lng: 1,
        },
      ],
      now,
    )
    expect(keys).toContain('first_heist')
    expect(keys).toContain('midnight_run')
    expect(keys).not.toContain('globe_trotters')
    expect(keys).not.toContain('most_wanted')
  })

  it('needs ten places, four food runs worth of sync, and a revealed secret', () => {
    const missions = Array.from({ length: 10 }, (_, i) => ({
      status: 'completed',
      category: i < 3 ? 'food_run' : 'adventure',
      completed_at: new Date(2026, 11, 9, 12, 0).toISOString(),
      lat: i,
      lng: 0,
    }))
    const keys = earnedAchievementKeys(missions, now)
    expect(keys).toContain('globe_trotters')
    expect(keys).toContain('sugar_syndicate')
    expect(keys).toContain('most_wanted')

    const revealed = earnedAchievementKeys(
      [
        {
          status: 'planned',
          category: 'surprise',
          completed_at: null,
          lat: 0,
          lng: 0,
          is_secret: true,
          revealed_at: '2026-12-01T00:00:00.000Z',
        },
        {
          status: 'planned',
          category: 'bucket_list',
          completed_at: null,
          lat: 1,
          lng: 1,
          checked_in: true,
        },
      ],
      now,
    )
    expect(revealed).toContain('the_reveal')
    expect(revealed).toContain('inside_job')
    expect(revealed).not.toContain('first_heist')
  })

  it('awards heat wave at four consecutive weeks', () => {
    const stamps = [0, 1, 2, 3].map((weeks) => {
      const d = new Date(now.getTime())
      d.setDate(d.getDate() - weeks * 7)
      d.setHours(20, 0, 0, 0)
      return d.toISOString()
    })
    const keys = earnedAchievementKeys(
      stamps.map((completed_at, i) => ({
        status: 'completed',
        category: 'memory',
        completed_at,
        lat: i,
        lng: 0,
      })),
      now,
    )
    expect(keys).toContain('heat_wave')
  })
})

describe('text safety', () => {
  it('escapes pin markup and rejects odd photo urls', () => {
    expect(escapeHtml(`<img alt="x" onload='alert(1)'>`)).not.toContain('<')
    expect(cleanCodename('Rook <script>')).toBe('Rook script')
    expect(sanitizePhotoUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizePhotoUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
    expect(sanitizePhotoUrl('data:image/jpeg;base64,aaaa')).toMatch(/^data:image\/jpeg/)
  })
})
