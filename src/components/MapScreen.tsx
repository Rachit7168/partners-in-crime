import { useEffect, useMemo, useRef, useState } from 'react'
import { Circle, MapContainer, Marker, Pane, Polyline, ScaleControl, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { CATEGORIES, CATEGORY_ORDER, STATUS_META, STATUS_ORDER } from '../lib/catalog'
import { countCompletedSince, escapeHtml, safeAvatar, sevenDaysAgo, wantedLevel, xpBar } from '../lib/game'
import { DEMO_CITY, distanceMeters, formatDistance, type LatLng } from '../lib/geo'
import { formatWhen } from '../lib/format'
import { canonicalPin, filterMapMissions, nextDateIdea, sortMapMissions, type MapCategory, type MapStatus, type MapTheme } from '../lib/mapExperience'
import type { MissionView } from '../lib/types'
import { CREW_ID } from '../lib/seed'
import { useAppStore } from '../store/useAppStore'
import { Composer, MissionCard } from './MissionPanels'
import { Star } from './Icons'

function personIcon(avatar: string | null, name: string, hidden: boolean, partner = false) {
  const face = safeAvatar(avatar)
  const label = escapeHtml(name.toUpperCase().slice(0, 16) || 'YOU')
  return L.divIcon({
    className: 'pic-pin',
    html: `<div class="who${hidden ? ' is-dark' : ''}${partner ? ' is-partner' : ''}"><div class="who-face">${face}</div><div class="who-name">${label}</div></div>`,
    iconSize: [80, 58],
    iconAnchor: [40, 22],
  })
}

function missionIcon(mission: MissionView, selected: boolean) {
  const category = CATEGORIES[mission.category]
  const status = STATUS_META[mission.status]
  const glyph = mission.redacted ? '?' : category.glyph
  const color = mission.redacted ? '#c44dff' : category.color
  const live = mission.status === 'in_progress' ? ' is-live' : ''
  const sel = selected ? ' is-selected' : ''
  const completed = mission.status === 'completed' ? ' is-closed' : ''
  return L.divIcon({
    className: 'pic-pin',
    html: `<div class="job${live}${sel}${completed}" style="--pin:${color};--ring:${status.color}"><span>${glyph}</span>${mission.status === 'completed' ? '<small aria-hidden="true">✓</small>' : ''}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  })
}

function ClickCatcher({ placing, onPick }: { placing: boolean; onPick: (pin: LatLng) => void }) {
  const replay = useAppStore((s) => s.replay)
  const selected = useAppStore((s) => s.selectedMissionId)
  const selectMission = useAppStore((s) => s.selectMission)
  useMapEvents({
    click(event) {
      if (replay) return
      if (placing) onPick(canonicalPin(event.latlng))
      else if (selected) selectMission(null)
    },
  })
  return null
}

function fitCity(map: L.Map, points: LatLng[], sampleMode: boolean) {
  if (points.length === 0) {
    map.setView(sampleMode ? [DEMO_CITY.lat, DEMO_CITY.lng] : [0, 0], sampleMode ? 14 : 2)
    return
  }
  const origin = points[0].lng
  // Use the nearest wrapped copy instead of spanning nearly 360° across the antimeridian.
  const bounds = L.latLngBounds(points.map((point) => [point.lat, origin + canonicalPin({ lat: 0, lng: point.lng - origin }).lng]))
  map.fitBounds(bounds.pad(0.18), { animate: false, maxZoom: 16, padding: [36, 58] })
}

function Frame({ active }: { active: boolean }) {
  const map = useMap()
  const crewId = useAppStore((s) => s.crew?.id)
  const userId = useAppStore((s) => s.userId)
  const fitted = useRef<string | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])

  useEffect(() => {
    const session = `${crewId}/${userId}`
    if (!active || !crewId || fitted.current === session) return
    const timer = window.setTimeout(() => {
      map.invalidateSize()
      const { myPin, partnerPin, missions, replay, mode, crew, partnerMember } = useAppStore.getState()
      if (replay) return
      const points = [myPin, partnerMember?.sharing_location && !partnerMember.is_dark ? partnerPin : null, ...missions].filter((point): point is LatLng => Boolean(point))
      fitCity(map, points, mode === 'demo' && crew?.id === CREW_ID)
      fitted.current = session
    }, 80)
    return () => window.clearTimeout(timer)
  }, [active, crewId, userId, map])
  return null
}

function MissionCamera({ active, mission }: { active: boolean; mission: MissionView | null }) {
  const map = useMap()
  const id = mission?.id
  const lat = mission?.lat
  const lng = mission?.lng
  useEffect(() => {
    if (active && id && lat !== undefined && lng !== undefined) map.setView([lat, lng], Math.max(15, map.getZoom()), { animate: false })
  }, [active, id, lat, lng, map])
  return null
}

function ReplayCamera({ active }: { active: boolean }) {
  const map = useMap()
  const replay = useAppStore((s) => s.replay)
  const missions = useAppStore((s) => s.missions)
  const stepReplay = useAppStore((s) => s.stepReplay)
  const mission = replay ? missions.find((m) => m.id === replay.ids[replay.index]) : null
  const lat = mission?.lat
  const lng = mission?.lng
  const playing = replay?.playing
  useEffect(() => {
    if (!active || lat === undefined || lng === undefined) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) map.setView([lat, lng], 16, { animate: false })
    else map.flyTo([lat, lng], 16, { duration: 1.1 })
  }, [active, lat, lng, map])
  useEffect(() => {
    if (!active || !playing || lat === undefined || lng === undefined) return
    const timer = window.setTimeout(() => stepReplay(1), 2600)
    return () => window.clearTimeout(timer)
  }, [active, playing, lat, lng, replay?.index, stepReplay])
  return null
}

const TILE_SOURCE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'
const initialFilters = { query: '', status: 'all' as MapStatus, category: 'all' as MapCategory }

function readTheme(): MapTheme {
  try { return localStorage.getItem('pic-map-theme') === 'day' ? 'day' : 'night' }
  catch { return 'night' }
}

export function MapScreen({ active }: { active: boolean }) {
  // All pins come from the store's viewer-authorized projection.
  const mode = useAppStore((s) => s.mode)
  const deviceOptIn = useAppStore((s) => s.deviceOptIn)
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
  const openTab = useAppStore((s) => s.openTab)

  const mapRef = useRef<L.Map | null>(null)
  const [theme, setTheme] = useState<MapTheme>(readTheme)
  const [filters, setFilters] = useState(initialFilters)
  const [drawer, setDrawer] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [waypointId, setWaypointId] = useState<string | null>(null)
  const [sharingError, setSharingError] = useState<string | null>(null)
  const [locationBusy, setLocationBusy] = useState(false)
  const [tileFailed, setTileFailed] = useState(false)

  const sampleMode = mode === 'demo' && crew?.id === CREW_ID
  const selected = missions.find((m) => m.id === selectedId) ?? null
  const sharing = Boolean(meMember?.sharing_location)
  const dark = Boolean(meMember?.is_dark)
  // Redundant check at the display boundary: don't render a cached pin when the member is hidden.
  const visiblePartnerPin = partnerMember?.sharing_location && !partnerMember.is_dark ? partnerPin : null
  const distance = myPin && visiblePartnerPin ? `${formatDistance(distanceMeters(myPin, visiblePartnerPin))} apart` : null
  const filtered = useMemo(() => sortMapMissions(filterMapMissions(missions, filters)), [missions, filters])
  const displayed = selected && !filtered.some((mission) => mission.id === selected.id) ? [...filtered, selected] : filtered
  const waypoint = displayed.find((m) => m.id === waypointId && !m.redacted) ?? null
  const nextDate = nextDateIdea(filtered, myPin)
  const planned = missions.filter((m) => m.status === 'planned' || m.status === 'in_progress').length
  const completed = missions.filter((m) => m.status === 'completed').length
  const stars = wantedLevel(countCompletedSince(missions, sevenDaysAgo()))
  const progress = xpBar(crew?.xp ?? 0)
  const filterActive = filters.query !== '' || filters.status !== 'all' || filters.category !== 'all'

  const myIcon = useMemo(() => personIcon(profile?.avatar ?? null, profile?.codename || 'You', dark), [profile?.avatar, profile?.codename, dark])
  const partnerIcon = useMemo(() => personIcon(partner?.avatar ?? null, partner?.codename || 'Partner', false, true), [partner?.avatar, partner?.codename])

  useEffect(() => {
    if (!active) { setDrawer(false); setPlacing(false) }
  }, [active])
  useEffect(() => {
    if (!active) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (placing) setPlacing(false)
      else if (drawer) setDrawer(false)
      else if (composer) openComposer(null)
      else if (selectedId) selectMission(null)
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [active, composer, drawer, placing, selectedId, openComposer, selectMission])
  // Map preferences are device-wide, but mission and waypoint selections belong to the crew.
  useEffect(() => {
    setWaypointId(null)
    setPlacing(false)
    setDrawer(false)
    setFilters(initialFilters)
  }, [crew?.id, profile?.id])

  function toggleTheme() {
    const next = theme === 'night' ? 'day' : 'night'
    setTheme(next)
    setTileFailed(false)
    try { localStorage.setItem('pic-map-theme', next) } catch { /* theme still works in memory */ }
  }

  async function onDark() {
    if (locationBusy) return
    if (!sharing && !window.confirm('Share your live position with your partner? You can go dark anytime, and nothing is sent until you agree.')) return
    setLocationBusy(true)
    setSharingError(null)
    try {
      const result = await (sharing ? goDark(!dark) : enableDevice())
      if (!result.ok) setSharingError(result.error ?? 'Could not update your location sharing.')
    } catch { setSharingError('Could not update your location sharing. Try again in Settings.') }
    finally { setLocationBusy(false) }
  }

  function pickPin(pin: LatLng) {
    setPlacing(false)
    openComposer(canonicalPin(pin))
  }

  function startPlacement() {
    setDrawer(false)
    selectMission(null)
    setPlacing(true)
  }

  function selectPin(id: string) {
    setDrawer(false)
    setPlacing(false)
    selectMission(id)
  }

  function fitVisible() {
    const map = mapRef.current
    if (map) fitCity(map, [myPin, visiblePartnerPin, ...displayed].filter((point): point is LatLng => Boolean(point)), sampleMode)
  }

  const tileName = theme === 'night' ? 'World_Dark_Gray' : 'World_Light_Gray'
  const privacyLabel = !sharing ? 'Location off' : dark ? 'You are dark' : sampleMode && !deviceOptIn ? 'Sample sharing' : myPin ? 'Sharing enabled' : 'Waiting for location'
  const target = replay ? missions.find((m) => m.id === replay.ids[replay.index]) : null

  return (
    <section className={`map-screen${active ? '' : ' map-screen-hidden'}`} aria-hidden={!active} inert={!active}>
      <aside className="map-sidebar" aria-label="Crew operations">
        <header className="crew-header">
          <div className="crew-brand">
            <span className="brand-emblem" aria-hidden="true">P<span>♥</span>C</span>
            <span>PARTNERS <b>IN CRIME</b><small>THE CITY IS YOURS</small></span>
          </div>
          <div className="crew-signal">
            <span className="signal-dot" aria-hidden="true" /> {sampleMode ? 'Demo · Lisbon' : mode === 'demo' ? 'Local crew' : 'Private crew'}
          </div>
          <h1 className="crew-names">{profile?.codename || 'You'} <i>×</i> {partner?.codename || 'Partner'}</h1>
          <div className="crew-presence">
            <span aria-live="polite">{distance || (partnerMember && (!partnerMember.sharing_location || partnerMember.is_dark) ? 'Partner off the map' : 'Waiting for partner pin')}</span>
            <span className={`privacy-indicator ${sharing && !dark ? 'is-sharing' : ''}`}><span aria-hidden="true">◉</span> {privacyLabel}</span>
          </div>
          <div className="crew-actions">
            <button type="button" data-testid="go-dark" className="map-action privacy-action" disabled={locationBusy} onClick={() => void onDark()}>
              {locationBusy ? 'Updating…' : !sharing ? 'Go live' : dark ? 'Go live again' : 'Go dark'}
            </button>
            <NoticeBell unread={unread} notices={notifications} onOpen={markRead} onDismiss={dismiss} />
            <button type="button" className="map-action mobile-drawer-toggle" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
              {drawer ? 'Close pins' : `Pins (${filtered.length})`}
            </button>
          </div>
          {(sharingError || geoError) && <p className="map-warning" role="alert">{sharingError || geoError}</p>}
          {!partner && crew && <p className="map-warning">Invite your partner in Settings. Crew code: <b>{crew.invite_code}</b></p>}
        </header>
        <div className={`mission-board ${drawer ? 'is-open' : ''}`}>
          <div className="map-stats">
            <div><span>LEVEL</span><strong>{String(progress.level).padStart(2, '0')}</strong><small>{progress.into}/{progress.span} XP</small></div>
            <button type="button" onClick={() => openTab('status')} className="crew-stat-stars">
              <span>CREW HEAT</span><span className="map-stars" aria-label={`${stars} of 5 stars`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} on={i < stars} />)}</span><small>{completed} memories closed</small>
            </button>
          </div>
          <div className="board-head">
            <div><p className="eyebrow">CITY DOSSIER · {planned} OPEN</p><h2>Mission board</h2></div>
            <button className="map-action subtle" type="button" onClick={() => openTab('missions')}>Archive ↗</button>
          </div>
          <div className="map-filters">
            <label className="map-search"><span aria-hidden="true">⌕</span><input type="search" value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })} placeholder="Find a mission…" aria-label="Search map missions" /></label>
            <div className="map-filter-row">
              <label><span>STATUS</span><select aria-label="Filter map status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as MapStatus })}>
                <option value="all">All statuses</option>{STATUS_ORDER.map((key) => <option key={key} value={key}>{STATUS_META[key].label}</option>)}
              </select></label>
              <label><span>CATEGORY</span><select aria-label="Filter map category" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value as MapCategory })}>
                <option value="all">All categories</option>{CATEGORY_ORDER.map((key) => <option key={key} value={key}>{CATEGORIES[key].label}</option>)}<option value="classified">Classified</option>
              </select></label>
            </div>
            <div className="filter-summary"><span>{filtered.length} / {missions.length} pins shown</span>{filterActive && <button type="button" onClick={() => setFilters(initialFilters)}>Clear filters</button>}</div>
          </div>
          <ol className="board-list" aria-label="Map missions">
            {filtered.map((mission) => {
              const category = mission.redacted ? { glyph: '?', label: 'Classified', color: '#c44dff' } : CATEGORIES[mission.category]
              const status = STATUS_META[mission.status]
              return (
                <li key={mission.id}>
                  <button type="button" className={`board-mission ${selectedId === mission.id ? 'is-current' : ''}`} aria-current={selectedId === mission.id ? 'true' : undefined} onClick={() => selectPin(mission.id)}>
                    <span className="board-glyph" style={{ '--mission-color': category.color } as React.CSSProperties} aria-hidden="true">{category.glyph}</span>
                    <span className="board-mission-copy"><small>{category.label} <span>·</span> {status.label}</small><strong>{mission.redacted ? 'Classified mission' : mission.title}</strong><span>{mission.redacted ? 'Details locked' : mission.scheduled_at ? formatWhen(mission.scheduled_at) : 'No date set'}</span></span>
                    <b aria-hidden="true">›</b>
                  </button>
                </li>
              )
            })}
            {!filtered.length && <li className="board-empty">{missions.length === 0 ? 'No missions yet. Choose a spot on the map to start your story.' : 'No pins match. Try another search or clear the filters.'}</li>}
          </ol>
          <div className="board-footer">
            <button className="map-action idea-action" type="button" disabled={!nextDate || !!replay} onClick={() => nextDate && selectPin(nextDate.id)}>✧ Pick our next date</button>
            <small>{myPin ? 'Find the nearest visible planned mission.' : 'Find the next scheduled planned mission.'}</small>
          </div>
        </div>
      </aside>

      <div className={`map-stage theme-${theme}${placing ? ' is-placing' : ''}`}>
        <MapContainer ref={mapRef} center={sampleMode ? [DEMO_CITY.lat, DEMO_CITY.lng] : [0, 0]} zoom={sampleMode ? 14 : 2} minZoom={2} maxZoom={19} zoomControl={false} attributionControl={false} className="city-map">
          <TileLayer key={`${theme}-base`} url={`${TILE_SOURCE}/${tileName}_Base/MapServer/tile/{z}/{y}/{x}`} maxZoom={19} opacity={theme === 'night' ? 0.78 : 1} className="city-tiles" eventHandlers={{ tileerror: () => setTileFailed(true), tileload: () => setTileFailed(false) }} />
          <Pane name="cityLabels" style={{ zIndex: 250, pointerEvents: 'none' }}>
            <TileLayer key={`${theme}-labels`} url={`${TILE_SOURCE}/${tileName}_Reference/MapServer/tile/{z}/{y}/{x}`} maxZoom={19} className="city-labels" />
          </Pane>
          <ScaleControl position="bottomleft" imperial={false} />
          <ClickCatcher placing={placing} onPick={pickPin} />
          <Frame active={active} />
          <MissionCamera active={active && !replay} mission={selected} />
          <ReplayCamera active={active} />
          {myPin && <Marker position={[myPin.lat, myPin.lng]} icon={myIcon} zIndexOffset={500} title={dark ? 'Your private pin' : 'Your pin'} />}
          {visiblePartnerPin && partner && <Marker position={[visiblePartnerPin.lat, visiblePartnerPin.lng]} icon={partnerIcon} zIndexOffset={400} title={`${partner.codename || 'Partner'} pin`} />}
          {displayed.map((mission) => (
            <Marker key={mission.id} position={[mission.lat, mission.lng]} icon={missionIcon(mission, mission.id === selectedId)} title={mission.redacted ? 'Classified mission' : mission.title} eventHandlers={{ click: () => { if (!placing && !replay) selectPin(mission.id) } }} />
          ))}
          {selected && selected.category === 'bucket_list' && !selected.redacted && selected.status === 'planned' && (
            <Circle center={[selected.lat, selected.lng]} radius={100} pathOptions={{ color: '#8eb6ff', weight: 2, fillOpacity: 0.12 }} />
          )}
          {waypoint && myPin && !replay && <Polyline positions={[[myPin.lat, myPin.lng], [waypoint.lat, myPin.lng + canonicalPin({ lat: 0, lng: waypoint.lng - myPin.lng }).lng]]} pathOptions={{ color: '#fbb2f1', weight: 3, dashArray: '8 10', opacity: 0.95, interactive: false }} />}
          {composer && <Circle center={[composer.lat, composer.lng]} radius={18} pathOptions={{ color: '#f9dd94', weight: 3, fillOpacity: 0.3, interactive: false }} />}
        </MapContainer>

        <div className="map-vignette" aria-hidden="true" />
        <div className="map-top-ribbon">
          <div className="atlas-tag"><span>✦</span><div><small>FREE ROAM / 01</small><strong>{sampleMode ? 'Lisbon' : 'Our City'}</strong></div></div>
          <button type="button" className="map-action theme-switch" onClick={toggleTheme} aria-label={`Switch to ${theme === 'night' ? 'day' : 'night'} map`}><span aria-hidden="true">{theme === 'night' ? '☾' : '☀'}</span> {theme === 'night' ? 'Night' : 'Day'}</button>
        </div>
        {tileFailed && <div className="map-tile-warning" role="status">Some basemap tiles are unavailable. Your pins still work.</div>}

        <div className="map-controls" aria-label="Map controls">
          <div className="map-compass" aria-label="North is up"><b>N</b><span>▲</span></div>
          <div className="zoom-stack">
            <button type="button" aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()}>−</button>
          </div>
          <button type="button" title="Fit all visible pins" aria-label="Fit visible pins" onClick={fitVisible}>⛶</button>
          <button type="button" title="Center on my pin" aria-label="Center on my pin" disabled={!myPin} onClick={() => myPin && mapRef.current?.setView([myPin.lat, myPin.lng], 16)}>◎</button>
        </div>

        {placing && (
          <div className="placement-banner" role="status">
            <div><strong>Choose a meeting point</strong><span>Tap the map or use its center. Nothing is saved yet.</span></div>
            <button type="button" className="map-action" onClick={() => { const center = mapRef.current?.getCenter(); if (center) pickPin(center) }}>Use center</button>
            <button type="button" className="map-action subtle" onClick={() => setPlacing(false)}>Cancel</button>
          </div>
        )}
        {placing && <span className="map-crosshair" aria-hidden="true">+</span>}

        <div className="map-bottom-tools">
          {waypoint && myPin && !replay && <div className="waypoint-chip"><span>⇢ <b>{waypoint.title}</b> · {formatDistance(distanceMeters(myPin, waypoint))} direct</span><button type="button" aria-label="Clear waypoint" onClick={() => setWaypointId(null)}>×</button></div>}
          {replay && (
            <div className="replay-card">
              <p className="eyebrow">Memory lane · {replay.index + 1} / {replay.ids.length}</p>
              <strong>{target?.redacted ? 'Classified' : target?.title ?? '…'}</strong>
              <p className="text-xs text-white/65">{formatWhen(target?.completed_at)}</p>
              <div className="replay-actions">
                <button type="button" className="map-action" onClick={() => stepReplay(-1)}>Back</button>
                <button type="button" className="map-action" onClick={() => setReplayPlaying(!replay.playing)}>{replay.playing ? 'Pause' : 'Play'}</button>
                <button type="button" className="map-action" onClick={stopReplay}>Exit</button>
              </div>
            </div>
          )}
          {composer && <Composer pin={composer} />}
          {selected && !composer && !replay && <div className="selected-panel">
            {myPin && !selected.redacted && <div className="selected-waypoint"><button type="button" className="map-action" onClick={() => setWaypointId(waypointId === selected.id ? null : selected.id)}>{waypointId === selected.id ? '× Remove waypoint' : '⇢ Set waypoint'}</button><span>Straight-line distance, not directions.</span></div>}
            <MissionCard mission={selected} />
          </div>}
          {!composer && !selected && !replay && !placing && <div className="pin-toolbar">
            <span className="map-tip">Explore the city · choose your next adventure</span>
            <button type="button" className="drop-pin-btn" onClick={startPlacement}><span aria-hidden="true">＋</span> Drop pin</button>
          </div>}
        </div>
        <div className="map-attribution">Tiles © Esri, HERE, Garmin, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors, GIS user community</div>
      </div>
    </section>
  )
}

function NoticeBell({ unread, notices, onOpen, onDismiss }: {
  unread: number
  notices: { id: string; title: string; body: string; read: boolean }[]
  onOpen: () => void
  onDismiss: (id: string) => void
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="notice-bell">
      <button type="button" className="map-action" aria-expanded={shown} onClick={() => { setShown(!shown); if (!shown) onOpen() }}>Alerts {unread > 0 && <b>{unread}</b>}</button>
      {shown && (
        <div className="alert-drawer">
          <div className="alert-heading"><strong>Dispatch alerts</strong><button type="button" className="map-action subtle" onClick={() => setShown(false)}>Close</button></div>
          <ul>
            {notices.length === 0 && <li>No alerts yet.</li>}
            {notices.slice(0, 6).map((notice) => (
              <li key={notice.id}><strong>{notice.title}</strong><p>{notice.body}</p><button type="button" onClick={() => onDismiss(notice.id)}>Dismiss</button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
