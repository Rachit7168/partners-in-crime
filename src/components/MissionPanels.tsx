import { useState, type FormEvent } from 'react'
import { CATEGORIES, CATEGORY_ORDER, STATUS_META } from '../lib/catalog'
import { fromLocalInput, formatWhen, toLocalInput } from '../lib/format'
import { distanceMeters, formatDistance, type LatLng } from '../lib/geo'
import { CATEGORY_XP, isBucketUnlocked, sanitizePhotoUrl } from '../lib/game'
import { compressImage } from '../lib/photo'
import type { MissionCategory, MissionView } from '../lib/types'
import { useAppStore } from '../store/useAppStore'

export function MissionCard({ mission }: { mission: MissionView }) {
  const myPin = useAppStore((s) => s.myPin)
  const partnerPin = useAppStore((s) => s.partnerPin)
  const userId = useAppStore((s) => s.userId)
  const busy = useAppStore((s) => s.busy)
  const selectMission = useAppStore((s) => s.selectMission)
  const beginMission = useAppStore((s) => s.beginMission)
  const finishMission = useAppStore((s) => s.finishMission)
  const skipMission = useAppStore((s) => s.skipMission)
  const retryJob = useAppStore((s) => s.retryJob)
  const blowCover = useAppStore((s) => s.blowCover)
  const checkIn = useAppStore((s) => s.checkIn)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null)
    const result = await action()
    if (!result.ok) setError(result.error ?? 'That did not stick.')
  }

  const distance = myPin ? formatDistance(distanceMeters(myPin, mission)) : null
  const unlocked = isBucketUnlocked(mission, myPin, partnerPin)
  const photo = sanitizePhotoUrl(mission.photo_url)
  const category = CATEGORIES[mission.category]
  const status = STATUS_META[mission.status]

  return (
    <article data-testid="mission-card" className="sheet bracket pointer-events-auto max-h-[70dvh] overflow-auto rounded-t-2xl p-4 pb-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em]" style={{ color: status.color }}>
            {mission.redacted ? 'Classified' : category.label} · {status.label}
          </p>
          <h2 className="font-display text-4xl leading-none text-white">{mission.title}</h2>
        </div>
        <button type="button" className="btn btn-ghost !min-h-10 px-3 text-lg" onClick={() => selectMission(null)}>
          Close
        </button>
      </div>
      {mission.redacted ? (
        <p className="mt-3 text-[#f7e7ef]/80">
          Your partner planted this. The details stay locked until they blow the cover.
        </p>
      ) : (
        <>
          {mission.description && <p className="mt-3 text-[#f7e7ef]/85">{mission.description}</p>}
          <p className="mt-3 text-sm text-[#f7e7ef]/65">
            {formatWhen(mission.scheduled_at)}
            {distance ? ` · ${distance} from you` : ''}
            {mission.xp_reward ? ` · ${mission.xp_reward} XP` : ''}
          </p>
          {photo && (
            <img src={photo} alt="" className="mt-3 max-h-40 w-full rounded-lg object-cover" />
          )}
          {mission.category === 'bucket_list' && mission.status === 'planned' && (
            <p className="mt-3 text-sm text-[#8eb6ff]">
              {unlocked
                ? 'You are both close enough. The gate is open.'
                : 'Locked until you are both within 100 m, or you check in.'}
            </p>
          )}
        </>
      )}
      {error && <p className="mt-3 text-sm text-[#ff7a18]">{error}</p>}
      <div className="mt-4 grid grid-cols-1 gap-2">
        {!mission.redacted && mission.is_secret && !mission.revealed_at && mission.created_by === userId && (
          <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void run(() => blowCover(mission.id))}>
            Blow the cover
          </button>
        )}
        {!mission.redacted && mission.category === 'bucket_list' && !mission.checked_in && mission.status === 'planned' && (
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run(() => checkIn(mission.id))}>
            Check in
          </button>
        )}
        {!mission.redacted && mission.status === 'planned' && (
          <button type="button" className="btn btn-pink" disabled={busy} onClick={() => void run(() => beginMission(mission.id))}>
            Start mission
          </button>
        )}
        {!mission.redacted && mission.status === 'in_progress' && (
          <button type="button" className="btn btn-pink" disabled={busy} onClick={() => void run(() => finishMission(mission.id))}>
            Complete mission
          </button>
        )}
        {!mission.redacted && (mission.status === 'planned' || mission.status === 'in_progress') && (
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run(() => skipMission(mission.id))}>
            Skip
          </button>
        )}
        {!mission.redacted && mission.status === 'failed' && (
          <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void run(() => retryJob(mission.id))}>
            Retry
          </button>
        )}
        {mission.status === 'completed' && mission.completed_at && (
          <p className="text-sm text-[#ff2d78]">Closed {formatWhen(mission.completed_at)}</p>
        )}
      </div>
    </article>
  )
}

export function Composer({ pin }: { pin: LatLng }) {
  const openComposer = useAppStore((s) => s.openComposer)
  const saveMission = useAppStore((s) => s.saveMission)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<MissionCategory>('date_night')
  const [when, setWhen] = useState('')
  const [xp, setXp] = useState(CATEGORY_XP.date_night)
  const [secret, setSecret] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onPhoto(file: File | undefined) {
    if (!file) return
    try {
      setPhoto(await compressImage(file))
      setError(null)
    } catch (err) {
      setPhoto(null)
      setError(err instanceof Error ? err.message : 'Could not read that photo.')
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const result = await saveMission({
      title,
      description,
      category,
      lat: pin.lat,
      lng: pin.lng,
      scheduled_at: fromLocalInput(when),
      xp_reward: xp,
      is_secret: secret,
      photo_url: photo,
    })
    setBusy(false)
    if (!result.ok) setError(result.error ?? 'Could not drop that pin.')
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="sheet pointer-events-auto max-h-[78dvh] overflow-auto rounded-t-2xl p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-4xl text-white">New mission</h2>
        <button type="button" className="btn btn-ghost !min-h-10 px-3 text-lg" onClick={() => openComposer(null)}>
          Close
        </button>
      </div>
      <p className="text-xs text-[#f7e7ef]/55">
        {pin.lat.toFixed(4)}, {pin.lng.toFixed(4)}
      </p>
      <input className="field mt-3" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
      <textarea
        className="field mt-2 min-h-20"
        placeholder="What are you actually doing?"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {CATEGORY_ORDER.map((key) => (
          <button
            key={key}
            type="button"
            className="chip"
            aria-pressed={category === key}
            onClick={() => {
              setCategory(key)
              setXp(CATEGORY_XP[key])
            }}
          >
            {CATEGORIES[key].glyph} {CATEGORIES[key].label}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-xs uppercase tracking-[0.16em] text-[#f7e7ef]/55" htmlFor="when">
        When
      </label>
      <input id="when" className="field mt-1" type="datetime-local" value={when || toLocalInput(null)} onChange={(e) => setWhen(e.target.value)} />
      <label className="mt-3 block text-xs uppercase tracking-[0.16em] text-[#f7e7ef]/55" htmlFor="xp">
        Reward {xp} XP
      </label>
      <input
        id="xp"
        className="mt-1 w-full accent-[#ff2d78]"
        type="range"
        min={20}
        max={500}
        step={10}
        value={xp}
        onChange={(e) => setXp(Number(e.target.value))}
      />
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
        Secret — your partner sees a locked pin until you reveal it
      </label>
      <label className="mt-3 block text-xs uppercase tracking-[0.16em] text-[#f7e7ef]/55">
        Photo, optional
        <input
          className="mt-1 block w-full text-sm"
          type="file"
          accept="image/*"
          onChange={(e) => void onPhoto(e.target.files?.[0])}
        />
      </label>
      {error && <p className="mt-2 text-sm text-[#ff7a18]">{error}</p>}
      <button className="btn btn-pink mt-4 w-full" type="submit" disabled={busy}>
        Pin it
      </button>
    </form>
  )
}
