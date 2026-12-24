import { useState } from 'react'
import { AVATARS, safeAvatar } from '../lib/game'
import { CREW_ID, DEMO_PASSWORD, ROOK_EMAIL, VELVET_EMAIL } from '../lib/seed'
import { useAppStore } from '../store/useAppStore'

export function SettingsScreen() {
  const profileId = useAppStore((s) => s.profile?.id)
  // Identity drafts belong to the active profile, never the previous headset.
  return <SettingsForm key={profileId} />
}

function SettingsForm() {
  const mode = useAppStore((s) => s.mode)
  const email = useAppStore((s) => s.email)
  const profile = useAppStore((s) => s.profile)
  const partner = useAppStore((s) => s.partner)
  const crew = useAppStore((s) => s.crew)
  const meMember = useAppStore((s) => s.meMember)
  const deviceOptIn = useAppStore((s) => s.deviceOptIn)
  const saveIdentity = useAppStore((s) => s.saveIdentity)
  const enableDevice = useAppStore((s) => s.enableDevice)
  const stopSharing = useAppStore((s) => s.stopSharing)
  const goDark = useAppStore((s) => s.goDark)
  const signOut = useAppStore((s) => s.signOut)
  const swapHeadset = useAppStore((s) => s.swapHeadset)
  const resetDemo = useAppStore((s) => s.resetDemo)
  const [codename, setCodename] = useState(profile?.codename ?? '')
  const [avatar, setAvatar] = useState(safeAvatar(profile?.avatar))
  const [message, setMessage] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const sampleCrew = mode === 'demo' && crew?.id === CREW_ID
  const sharing = Boolean(meMember?.sharing_location)
  const dark = Boolean(meMember?.is_dark)

  return (
    <div className="screen">
      <div className="mx-auto max-w-lg space-y-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-[#c44dff]">
            {mode === 'demo' ? 'Demo mode' : 'Live'}
          </p>
          <h1 className="font-display text-6xl leading-none text-white">Settings</h1>
          {email && <p className="mt-1 text-sm text-[#f7e7ef]/60">{email}</p>}
        </div>

        <section className="dossier rounded-2xl p-4">
          <h2 className="font-display text-3xl text-white">Call sign</h2>
          <input className="field mt-2" value={codename} maxLength={16} onChange={(e) => setCodename(e.target.value)} />
          <div className="mt-3 grid grid-cols-8 gap-2">
            {AVATARS.map((face) => (
              <button
                key={face}
                type="button"
                aria-pressed={avatar === face}
                className={`grid h-10 place-items-center rounded-lg text-xl ${avatar === face ? 'bg-[#ff2d78]' : 'bg-white/5'}`}
                onClick={() => setAvatar(face)}
              >
                {face}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-teal mt-3 w-full"
            onClick={() => {
              void saveIdentity(codename, avatar).then((result) => {
                setMessage(result.ok ? 'Codename saved.' : result.error ?? 'Could not save.')
              })
            }}
          >
            Save identity
          </button>
        </section>

        <section className="dossier rounded-2xl p-4">
          <h2 className="font-display text-3xl text-white">Crew code</h2>
          <p className="font-display text-5xl tracking-[0.25em] text-[#2de2c5]">{crew?.invite_code}</p>
          <p className="text-sm text-[#f7e7ef]/65">
            {partner ? `Paired with ${partner.codename}.` : 'One seat left. Send this code to your partner.'}
          </p>
          <button
            type="button"
            className="btn btn-ghost mt-3 w-full"
            onClick={() => {
              if (!crew) return
              void navigator.clipboard?.writeText(crew.invite_code).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }}
          >
            {copied ? 'Copied' : 'Copy code'}
          </button>
        </section>

        <section className="dossier rounded-2xl p-4">
          <h2 className="font-display text-3xl text-white">Location</h2>
          <p className="mt-1 text-sm text-[#f7e7ef]/70">
            Nothing is shared until you opt in. Go Dark hides your pin immediately. Turning sharing off deletes the published coordinate.
          </p>
          <p className="mt-2 text-sm">
            Status: {sharing ? (dark ? 'Dark' : 'Sharing') : 'Off the map'}
            {deviceOptIn ? ' · this device' : sampleCrew ? ' · sample pin' : ''}
          </p>
          <div className="mt-3 grid gap-2">
            {!deviceOptIn && (
              <button
                type="button"
                className="btn btn-pink"
                onClick={() => {
                  const agreed = window.confirm(
                    'Use this device’s GPS? Your partner will see that live position while you are not dark.',
                  )
                  if (!agreed) return
                  void enableDevice().then((result) => {
                    if (!result.ok) setMessage(result.error ?? 'Could not start sharing.')
                  })
                }}
              >
                Use this device
              </button>
            )}
            {sharing && (
              <button type="button" className="btn btn-ghost" onClick={() => void goDark(!dark)}>
                {dark ? 'Show my pin again' : 'Go dark'}
              </button>
            )}
            {sharing && (
              <button type="button" className="btn btn-ghost" onClick={() => void stopSharing()}>
                Stop sharing
              </button>
            )}
          </div>
        </section>

        {sampleCrew && (
          <section className="dossier rounded-2xl p-4">
            <h2 className="font-display text-3xl text-white">Demo tools</h2>
            <p className="mt-1 text-sm text-[#f7e7ef]/70">
              Sample data stays on this device. Log in as {ROOK_EMAIL} or {VELVET_EMAIL} with password {DEMO_PASSWORD}, or swap headsets to see a secret from the other side.
            </p>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => {
                  void swapHeadset().then((result) => {
                    if (!result.ok) setMessage(result.error ?? 'Could not swap.')
                  })
                }}
              >
                See the city as {partner?.codename || 'your partner'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  if (window.confirm('Reset only the sample Lisbon crew and its missions? Your other local crews will be kept.')) {
                    void resetDemo()
                  }
                }}
              >
                Reset sample crew
              </button>
            </div>
          </section>
        )}

        {message && <p className="text-sm text-[#ffc857]">{message}</p>}

        <button type="button" className="btn btn-ghost w-full" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </div>
  )
}
