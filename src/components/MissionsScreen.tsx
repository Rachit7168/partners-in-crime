import { useMemo, useState } from 'react'
import { CATEGORIES, CATEGORY_ORDER, STATUS_META, STATUS_ORDER } from '../lib/catalog'
import { formatWhen } from '../lib/format'
import type { MissionCategory, MissionStatus } from '../lib/types'
import { useAppStore } from '../store/useAppStore'

export function MissionsScreen() {
  const missions = useAppStore((s) => s.missions)
  const userId = useAppStore((s) => s.userId)
  const partner = useAppStore((s) => s.partner)
  const selectMission = useAppStore((s) => s.selectMission)
  const startReplay = useAppStore((s) => s.startReplay)
  const [status, setStatus] = useState<MissionStatus | 'all'>('all')
  const [category, setCategory] = useState<MissionCategory | 'all'>('all')
  const [who, setWho] = useState<'all' | 'me' | 'partner'>('all')
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return missions
      .filter((mission) => (status === 'all' ? true : mission.status === status))
      .filter((mission) => (category === 'all' ? true : !mission.redacted && mission.category === category))
      .filter((mission) => {
        if (who === 'all') return true
        if (who === 'me') return mission.created_by === userId
        return mission.created_by !== userId
      })
      .slice()
      .sort((a, b) => (b.scheduled_at || b.created_at).localeCompare(a.scheduled_at || a.created_at))
  }, [missions, status, category, who, userId])

  return (
    <div className="screen">
      <div className="mx-auto max-w-lg">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-[#2de2c5]">Case file</p>
            <h1 className="font-display text-6xl leading-none text-white">Missions</h1>
          </div>
          <button
            type="button"
            className="btn btn-teal !min-h-11 text-lg"
            onClick={() => {
              const result = startReplay()
              setError(result.ok ? null : result.error ?? 'Nothing to replay.')
            }}
          >
            Memory lane
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-[#ff7a18]">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <FilterChip label="All" pressed={status === 'all'} onClick={() => setStatus('all')} />
          {STATUS_ORDER.map((key) => (
            <FilterChip
              key={key}
              label={STATUS_META[key].label}
              pressed={status === key}
              onClick={() => setStatus(key)}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <FilterChip label="Any job" pressed={category === 'all'} onClick={() => setCategory('all')} />
          {CATEGORY_ORDER.map((key) => (
            <FilterChip
              key={key}
              label={CATEGORIES[key].label}
              pressed={category === key}
              onClick={() => setCategory(key)}
            />
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <FilterChip label="Everyone" pressed={who === 'all'} onClick={() => setWho('all')} />
          <FilterChip label="Mine" pressed={who === 'me'} onClick={() => setWho('me')} />
          <FilterChip
            label={partner?.codename || 'Partner'}
            pressed={who === 'partner'}
            onClick={() => setWho('partner')}
          />
        </div>
        {missions.length === 0 && (
          <p className="mt-8 text-[#f7e7ef]/70">The city is quiet. Drop a pin on the map.</p>
        )}
        {missions.length > 0 && filtered.length === 0 && (
          <p className="mt-8 text-[#f7e7ef]/70">Nothing in the file matches that filter.</p>
        )}
        <ol className="mt-4 space-y-3">
          {filtered.map((mission) => {
            const meta = STATUS_META[mission.status]
            const cat = CATEGORIES[mission.category]
            return (
              <li key={mission.id}>
                <button
                  type="button"
                  className="dossier w-full rounded-2xl p-3 text-left"
                  onClick={() => selectMission(mission.id)}
                >
                  <p className="text-[11px] uppercase tracking-[0.16em]" style={{ color: meta.color }}>
                    {mission.redacted ? 'Classified' : cat.label} · {meta.label}
                  </p>
                  <p className="font-display text-3xl leading-none text-white">{mission.title}</p>
                  <p className="mt-1 text-sm text-[#f7e7ef]/65">
                    {mission.redacted ? 'Details locked' : formatWhen(mission.scheduled_at || mission.created_at)}
                    {!mission.redacted && mission.xp_reward ? ` · ${mission.xp_reward} XP` : ''}
                  </p>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

function FilterChip({
  label,
  pressed,
  onClick,
}: {
  label: string
  pressed: boolean
  onClick: () => void
}) {
  return (
    <button type="button" className="chip shrink-0" aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  )
}
