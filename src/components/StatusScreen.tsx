import { ACHIEVEMENTS, countCompletedSince, daysTogether, heatStreak, placesVisited, RELATIONSHIP_LABEL, RELATIONSHIP_ORDER, sevenDaysAgo, wantedLevel, xpBar } from '../lib/game'
import { formatKm } from '../lib/geo'
import { useAppStore } from '../store/useAppStore'
import { Star } from './Icons'

export function StatusScreen() {
  const crew = useAppStore((s) => s.crew)
  const profile = useAppStore((s) => s.profile)
  const partner = useAppStore((s) => s.partner)
  const missions = useAppStore((s) => s.missions)
  const achievements = useAppStore((s) => s.achievements)
  const updateRelationship = useAppStore((s) => s.updateRelationship)
  const updateAnniversary = useAppStore((s) => s.updateAnniversary)

  if (!crew) return null
  const bar = xpBar(crew.xp)
  const completed = missions.filter((m) => m.status === 'completed')
  const stars = wantedLevel(countCompletedSince(missions, sevenDaysAgo()))
  const heat = heatStreak(completed.map((m) => m.completed_at))
  const places = placesVisited(missions)
  const days = daysTogether(crew.anniversary_date)
  const unlocked = new Map(achievements.map((a) => [a.key, a.unlocked_at]))

  return (
    <div className="screen">
      <div className="mx-auto max-w-lg">
        <p className="text-xs uppercase tracking-[0.28em] text-[#ff7a18]">Dossier</p>
        <h1 className="font-display text-6xl leading-none text-white">Status</h1>
        <p className="mt-2 font-display text-3xl text-[#f7e7ef]/80">
          {(profile?.codename || 'You').toUpperCase()}
          <span className="text-[#ff2d78]"> × </span>
          {(partner?.codename || 'Partner').toUpperCase()}
        </p>

        <section className="dossier mt-5 rounded-2xl p-4">
          <div className="flex items-end justify-between gap-3">
            <label className="block">
              <span className="text-[11px] uppercase tracking-[0.18em] text-[#f7e7ef]/50">Relationship</span>
              <select
                className="field mt-1 font-display text-2xl"
                value={crew.relationship_status}
                onChange={(event) => {
                  const value = event.target.value as typeof crew.relationship_status
                  void updateRelationship(value)
                }}
              >
                {RELATIONSHIP_ORDER.map((status) => (
                  <option key={status} value={status}>
                    {RELATIONSHIP_LABEL[status]}
                  </option>
                ))}
              </select>
            </label>
            <div className="text-right">
              <p className="font-display text-6xl leading-none text-white">{days ?? '—'}</p>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#2de2c5]">Days together</p>
            </div>
          </div>
          <label className="mt-3 block text-xs text-[#f7e7ef]/60" htmlFor="anniversary">
            Anniversary
            <input
              id="anniversary"
              className="field mt-1"
              type="date"
              value={crew.anniversary_date ?? ''}
              onChange={(event) => void updateAnniversary(event.target.value || null)}
            />
          </label>
        </section>

        <section className="dossier mt-3 rounded-2xl p-4">
          <div className="flex items-end justify-between">
            <p className="font-display text-5xl text-white">Level {bar.level}</p>
            <p className="text-sm text-[#f7e7ef]/70">
              {bar.into} / {bar.span} XP
            </p>
          </div>
          <div className="xp-track mt-3" aria-hidden="true">
            <div className="xp-fill" style={{ width: `${Math.round(bar.ratio * 100)}%` }} />
          </div>
          <p className="mt-2 text-xs text-[#f7e7ef]/50">XP lands when a mission is completed. The curve is shared with the database.</p>
        </section>

        <section className="mt-3 grid grid-cols-2 gap-3">
          <div className="dossier rounded-2xl p-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#ffc857]">Wanted level</p>
            <div className="mt-2 flex" aria-label={`${stars} of 5 stars`}>
              {Array.from({ length: 5 }, (_, i) => (
                <Star key={i} on={i < stars} />
              ))}
            </div>
            <p className="mt-2 text-xs text-[#f7e7ef]/55">Missions closed in the last 7 days.</p>
          </div>
          <div className="dossier rounded-2xl p-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#ff2d78]">Heat</p>
            <p className="font-display text-5xl leading-none text-white">{heat}</p>
            <p className="mt-1 text-xs text-[#f7e7ef]/55">
              {heat === 1 ? 'week streak' : 'weeks streak'}. A week counts when you finish one job.
            </p>
          </div>
        </section>

        <section className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat value={String(completed.length)} label="Closed" />
          <Stat value={String(places)} label="Places" />
          <Stat value={formatKm(crew.distance_together_m)} label="Together" />
        </section>

        <h2 className="font-display mt-6 text-4xl text-white">Badges</h2>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {ACHIEVEMENTS.map((badge) => {
            const at = unlocked.get(badge.key)
            return (
              <li key={badge.key} className={`rounded-2xl border p-3 ${at ? 'border-[#ff2d78]/60 bg-[#ff2d78]/10' : 'border-white/10 opacity-60'}`}>
                <p className="font-display text-2xl leading-none text-white">{badge.name}</p>
                <p className="mt-1 text-xs text-[#f7e7ef]/70">{badge.detail}</p>
                <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-[#2de2c5]">
                  {at ? 'Unlocked' : 'Locked'}
                </p>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="dossier rounded-2xl px-2 py-3">
      <p className="font-display text-3xl leading-none text-white">{value}</p>
      <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-[#f7e7ef]/55">{label}</p>
    </div>
  )
}
