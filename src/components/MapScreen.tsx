import { useEffect, useMemo, useRef, useState } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { CATEGORIES, STATUS_META } from '../lib/catalog'
import { escapeHtml, safeAvatar } from '../lib/game'
import { DEMO_CITY, distanceMeters, formatDistance } from '../lib/geo'
import { formatWhen } from '../lib/format'
import type { MissionView } from '../lib/types'
import { useAppStore } from '../store/useAppStore'
import { Composer, MissionCard } from './MissionPanels'

function personIcon(avatar: string | null, name: string, hidden: boolean) {
  const face = safeAvatar(avatar)
  const label = escapeHtml(name.toUpperCase().slice(0, 12) || 'YOU')
  return L.divIcon({
    className: 'pic-pin',
    html: `<div class="who${hidden ? ' is-dark' : ''}"><div class="who-face">${face}</div><div class="who-name">${label}</div></div>`,
    iconSize: [64, 56],
    iconAnchor: [32, 24],
  })
}

function missionIcon(mission: MissionView, selected: boolean) {
  const category = CATEGORIES[mission.category]
  const status = STATUS_META[mission.status]
  const glyph = mission.redacted ? '?' : category.glyph
  const color = mission.redacted ? '#c44dff' : category.color
  const live = mission.status === 'in_progress' ? ' is-live' : ''
  const sel = selected ? ' is-selected' : ''
  return L.divIcon({
    className: 'pic-pin',
    html: `<div class="job${live}${sel}" style="--pin:${color};--ring:${status.color}"><span>${glyph}</span></div>`,
    iconSize: [44, 52],
    iconAnchor: [22, 46],
  })
}

function ClickCatcher() {
  const replay = useAppStore((s) => s.replay)
  const selected = useAppStore((s) => s.selectedMissionId)
  const selectMission = useAppStore((s) => s.selectMission)
  const openComposer = useAppStore((s) => s.openComposer)
  useMapEvents({
    click(event) {
      if (replay?.playing) return
      if (selected) {
        selectMission(null)
        return
      }
      openComposer({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })
  return null
}

function Frame({ active }: { active: boolean }) {
  const map = useMap()
  const crewId = useAppStore((s) => s.crew?.id)
  const fitted = useRef<string | null>(null)

  useEffect(() => {
    if (!active || !crewId || fitted.current === crewId) return
    const timer = window.setTimeout(() => {
      map.invalidateSize()
      const { myPin, partnerPin, missions, replay } = useAppStore.getState()
      if (replay) return
      const points = [
        myPin && L.latLng(myPin.lat, myPin.lng),
        partnerPin && L.latLng(partnerPin.lat, partnerPin.lng),
        ...missions.map((m) => L.latLng(m.lat, m.lng)),
      ].filter((point): point is L.LatLng => Boolean(point))
      if (points.length === 0) return
      map.fitBounds(L.latLngBounds(points).pad(0.25), { animate: false, maxZoom: 16 })
      fitted.current = crewId
    }, 80)
    return () => window.clearTimeout(timer)
  }, [active, crewId, map])

  return null
}

function ReplayCamera() {
  const map = useMap()
  const replay = useAppStore((s) => s.replay)
  const missions = useAppStore((s) => s.missions)
  const stepReplay = useAppStore((s) => s.stepReplay)

  useEffect(() => {
    if (!replay?.playing) return
    const mission = missions.find((m) => m.id === replay.ids[replay.index])
    if (!mission) return
    map.flyTo([mission.lat, mission.lng], 16, { duration: 1.1 })
    const timer = window.setTimeout(() => stepReplay(1), 2600)
    return () => window.clearTimeout(timer)
  }, [replay, missions, map, stepReplay])

  return null
}

export function MapScreen({ active }: { active: boolean }) {
  const mode = useAppStore((s) => s.mode)
  const profile = useAppStore((s) => s.profile)
  const partner = useAppStore((s) => s.partner)
  const meMember = useAppStore((s) => s.meMember)
  const partnerMember = useAppStore((s) => s.partnerMember)
  const myPin = useAppStore((s) => s.myPin)
  const partnerPin = useAppStore((s) => s.partnerPin)
  const missions = useAppStore((s) => s.missions)
  const crew = useAppStore((s) => s.crew)
  const selectedId = useAppStore((s) => s.selectedMissionId)
  const composer = useAppStore((s) => s.composer)
  const replay = useAppStore((s) => s.replay)
  const notifications = useAppStore((s) => s.notifications)
  const unread = useAppStore((s) => s.unread)
  const geoError = useAppStore((s) => s.geoError)
  const selectMission = useAppStore((s) => s.selectMission)
  const openComposer = useAppStore((s) => s.openComposer)
  const goDark = useAppStore((s) => s.goDark)
  const enableDevice = useAppStore((s) => s.enableDevice)
  const markRead = useAppStore((s) => s.markRead)
  const dismiss = useAppStore((s) => s.dismiss)
  const setReplayPlaying = useAppStore((s) => s.setReplayPlaying)
  const stepReplay = useAppStore((s) => s.stepReplay)
  const stopReplay = useAppStore((s) => s.stopReplay)

  const selected = missions.find((m) => m.id === selectedId) ?? null
  const liveJob = missions.find((m) => m.status === 'in_progress')
  const sharing = Boolean(meMember?.sharing_location)
  const dark = Boolean(meMember?.is_dark)
  const distance =
    myPin && partnerPin ? `Partner is ${formatDistance(distanceMeters(myPin, partnerPin))} away` : null

  const myIcon = useMemo(
    () => personIcon(profile?.avatar ?? null, profile?.codename || 'You', dark),
    [profile?.avatar, profile?.codename, dark],
  )
  const partnerIcon = useMemo(
    () => personIcon(partner?.avatar ?? null, partner?.codename || 'Partner', false),
    [partner?.avatar, partner?.codename],
  )

  function onDark() {
    if (!sharing) {
      const ok = window.confirm(
        'Share your live position with your partner? You can go dark anytime, and nothing is sent until you agree.',
      )
      if (ok) void enableDevice()
      return
    }
    void goDark(!dark)
  }

  const darkLabel = !sharing ? 'Go live' : dark ? "You're dark" : 'Go dark'

  return (
    <div className={`absolute inset-0 ${active ? '' : 'invisible'}`} aria-hidden={!active}>
      <MapContainer
        center={[DEMO_CITY.lat, DEMO_CITY.lng]}
        zoom={14}
        zoomControl={false}
        attributionControl={false}
        className="h-full w-full"
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          maxZoom={19}
        />
        <ClickCatcher />
        <Frame active={active} />
        <ReplayCamera />
        {myPin && (
          <Marker position={[myPin.lat, myPin.lng]} icon={myIcon} zIndexOffset={500} />
        )}
        {partnerPin && partner && (
          <Marker position={[partnerPin.lat, partnerPin.lng]} icon={partnerIcon} zIndexOffset={400} />
        )}
        {missions.map((mission) => (
          <Marker
            key={mission.id}
            position={[mission.lat, mission.lng]}
            icon={missionIcon(mission, mission.id === selectedId)}
            eventHandlers={{ click: () => selectMission(mission.id) }}
          />
        ))}
        {selected && selected.category === 'bucket_list' && !selected.redacted && selected.status === 'planned' && (
          <Circle
            center={[selected.lat, selected.lng]}
            radius={100}
            pathOptions={{ color: '#8eb6ff', weight: 1, fillOpacity: 0.08 }}
          />
        )}
      </MapContainer>

      <div className="pointer-events-none absolute inset-0 z-[500] flex flex-col justify-between overflow-hidden pb-[calc(72px+env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto space-y-2 p-3">
          <div className="hud-card flex items-start justify-between gap-3 rounded-2xl px-3 py-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#2de2c5]">
                {mode === 'demo' ? 'Sample crew · Lisbon' : 'Live crew'}
                {crew ? ` · ${crew.invite_code}` : ''}
              </p>
              <p className="font-display text-3xl leading-none text-white">
                {(profile?.codename || 'You').toUpperCase()}
                <span className="text-[#ff2d78]"> × </span>
                {(partner?.codename || '…').toUpperCase()}
              </p>
              <p className="mt-1 text-sm text-[#f7e7ef]/80" aria-live="polite">
                {distance ||
                  (partnerMember && (!partnerMember.sharing_location || partnerMember.is_dark)
                    ? 'Partner is off the map'
                    : 'Waiting on a partner pin')}
              </p>
              <p className="mt-1 text-[10px] text-white/45">
                Map ©{' '}
                <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                  OpenStreetMap
                </a>
                , Esri, HERE, Garmin
              </p>
            </div>
            <button
              type="button"
              data-testid="go-dark"
              className={`btn !min-h-11 shrink-0 px-3 text-lg ${dark || !sharing ? 'btn-ghost' : 'btn-pink'}`}
              onClick={onDark}
            >
              {darkLabel}
            </button>
          </div>
          {geoError && <p className="rounded-xl bg-black/70 px-3 py-2 text-sm text-[#ff7a18]">{geoError}</p>}
          {!partner && crew && (
            <div className="rounded-xl bg-black/70 px-3 py-2 text-sm">
              Waiting for your partner. Code <span className="font-display text-2xl tracking-[0.2em]">{crew.invite_code}</span>
            </div>
          )}
          {liveJob && !selected && !composer && (
            <button
              type="button"
              data-testid="active-job"
              className="rounded-xl bg-black/70 px-3 py-2 text-left"
              onClick={() => selectMission(liveJob.id)}
            >
              <span className="text-[10px] uppercase tracking-[0.18em] text-[#ff7a18]">In progress</span>
              <span className="mt-0.5 block font-display text-2xl text-white">{liveJob.title}</span>
            </button>
          )}
          <NoticeBell unread={unread} notices={notifications} onOpen={markRead} onDismiss={dismiss} />
        </div>

        <div className="pointer-events-none px-3">
          {replay && (
            <div className="pointer-events-auto mb-2 rounded-2xl bg-black/80 p-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#c44dff]">Memory lane</p>
              <p className="font-display text-2xl text-white">
                {missions.find((m) => m.id === replay.ids[replay.index])?.title ?? '…'}
              </p>
              <p className="text-xs text-[#f7e7ef]/60">
                {replay.index + 1} / {replay.ids.length} ·{' '}
                {formatWhen(missions.find((m) => m.id === replay.ids[replay.index])?.completed_at)}
              </p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="btn btn-ghost !min-h-10 flex-1 text-lg" onClick={() => stepReplay(-1)}>
                  Back
                </button>
                <button
                  type="button"
                  className="btn btn-teal !min-h-10 flex-1 text-lg"
                  onClick={() => setReplayPlaying(!replay.playing)}
                >
                  {replay.playing ? 'Pause' : 'Play'}
                </button>
                <button type="button" className="btn btn-ghost !min-h-10 flex-1 text-lg" onClick={stopReplay}>
                  Exit
                </button>
              </div>
            </div>
          )}
          {composer && <Composer pin={composer} />}
          {selected && !composer && <MissionCard mission={selected} />}
          {!composer && !selected && (
            <div className="pointer-events-auto mb-2 flex justify-end">
              <button
                type="button"
                className="btn btn-pink !min-h-11 whitespace-nowrap !px-3 !text-xl"
                onClick={() => openComposer(myPin ?? DEMO_CITY)}
              >
                Drop pin
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function NoticeBell({
  unread,
  notices,
  onOpen,
  onDismiss,
}: {
  unread: number
  notices: { id: string; title: string; body: string; read: boolean }[]
  onOpen: () => void
  onDismiss: (id: string) => void
}) {
  const open = useAppStore((s) => s.tab === 'map')
  const [shown, setShown] = useState(false)
  if (!open) return null
  return (
    <div>
      <button
        type="button"
        className="rounded-full bg-black/70 px-3 py-1 text-xs uppercase tracking-[0.16em]"
        onClick={() => {
          setShown((value) => !value)
          onOpen()
        }}
      >
        Alerts {unread > 0 ? unread : ''}
      </button>
      {shown && (
        <ul className="mt-2 max-h-40 space-y-2 overflow-auto">
          {notices.length === 0 && <li className="text-sm text-white/60">No alerts yet.</li>}
          {notices.slice(0, 6).map((notice) => (
            <li key={notice.id} className="rounded-xl bg-black/75 px-3 py-2 text-sm">
              <p className="font-medium">{notice.title}</p>
              <p className="text-white/70">{notice.body}</p>
              <button type="button" className="mt-1 text-xs text-[#2de2c5]" onClick={() => onDismiss(notice.id)}>
                Dismiss
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
