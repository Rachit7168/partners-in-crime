import { useEffect, useRef } from 'react'
import { distanceMeters, NEARBY_CLEAR_M, NEARBY_RADIUS_M, orbitPoint } from '../lib/geo'
import { CREW_ID } from '../lib/seed'
import { setNearbyLatched, useAppStore } from '../store/useAppStore'

/** Location publishing, the demo partner loop, nearby alerts, and toast timing. */
export function Systems() {
  const mode = useAppStore((s) => s.mode)
  const deviceOptIn = useAppStore((s) => s.deviceOptIn)
  const meMember = useAppStore((s) => s.meMember)
  const partnerMember = useAppStore((s) => s.partnerMember)
  const samplePartner = useAppStore((s) => s.crew?.id === CREW_ID &&
    s.db?.locations.some((row) => row.user_id === s.partnerMember?.user_id && row.source === 'sample'))
  const userId = useAppStore((s) => s.userId)
  const myPin = useAppStore((s) => s.myPin)
  const partnerPin = useAppStore((s) => s.partnerPin)
  const nearbyLatched = useAppStore((s) => s.nearbyLatched)
  const toast = useAppStore((s) => s.toast)
  const noteFix = useAppStore((s) => s.noteFix)
  const setSim = useAppStore((s) => s.setSim)
  const setGeoError = useAppStore((s) => s.setGeoError)
  const pingNearby = useAppStore((s) => s.pingNearby)
  const dismissToast = useAppStore((s) => s.dismissToast)
  const sharing = Boolean(meMember?.sharing_location)
  const dark = Boolean(meMember?.is_dark)

  useEffect(() => {
    if (!deviceOptIn || !userId || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        noteFix({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      },
      (err) => {
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission is off. The pin stays where it was.'
            : 'This device could not find you.',
        )
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [deviceOptIn, userId, sharing, dark, noteFix, setGeoError])

  useEffect(() => {
    if (mode !== 'demo' || !partnerMember || !samplePartner) {
      setSim(null)
      return
    }
    if (!partnerMember.sharing_location || partnerMember.is_dark) {
      setSim(null)
      return
    }
    const tick = () => setSim(orbitPoint(Date.now()))
    tick()
    const id = window.setInterval(tick, 1500)
    return () => window.clearInterval(id)
  }, [mode, partnerMember, samplePartner, setSim])

  const latched = useRef(nearbyLatched)
  latched.current = nearbyLatched

  useEffect(() => {
    if (!myPin || !partnerPin) {
      if (latched.current) setNearbyLatched(false)
      return
    }
    const meters = distanceMeters(myPin, partnerPin)
    if (!latched.current && meters <= NEARBY_RADIUS_M) pingNearby()
    else if (latched.current && meters >= NEARBY_CLEAR_M) setNearbyLatched(false)
  }, [myPin, partnerPin, pingNearby])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(dismissToast, 3200)
    return () => window.clearTimeout(id)
  }, [toast, dismissToast])

  return null
}
