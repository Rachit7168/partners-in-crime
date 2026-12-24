import { useState, type FormEvent } from 'react'
import { AVATARS, safeAvatar } from '../lib/game'
import { useAppStore } from '../store/useAppStore'

export function Splash() {
  return (
    <div className="grid h-full place-items-center">
      <div className="text-center">
        <p className="font-display text-5xl text-white">Partners</p>
        <p className="font-display text-5xl text-[#ff2d78]">in Crime</p>
        <p className="mt-3 text-sm text-[#f7e7ef]/70">Wiring the city…</p>
      </div>
    </div>
  )
}

export function Onboarding({ step }: { step: 'auth' | 'identity' | 'pair' }) {
  const mode = useAppStore((s) => s.mode)
  if (step === 'auth') return <AuthStep demo={mode === 'demo'} />
  if (step === 'identity') return <IdentityStep />
  return <PairStep />
}

function AuthStep({ demo }: { demo: boolean }) {
  const signIn = useAppStore((s) => s.signIn)
  const signUp = useAppStore((s) => s.signUp)
  const enterDemo = useAppStore((s) => s.enterDemo)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = mode === 'login' ? await signIn(email, password) : await signUp(email, password)
    setBusy(false)
    if (!result.ok) setError(result.error ?? 'That did not go through.')
  }

  return (
    <div className="screen !z-30">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center">
        <p className="text-xs uppercase tracking-[0.35em] text-[#2de2c5]">
          {demo ? 'Demo mode · sample city' : 'Live crew file'}
        </p>
        <h1 className="font-display mt-2 text-7xl leading-[0.85] text-white">
          Partners
          <br />
          <span className="text-[#ff2d78]">in Crime</span>
        </h1>
        <p className="mt-4 max-w-sm text-[#f7e7ef]/80">
          Two players. One map. Pin the dates, the dares, and the places you want to remember.
        </p>
        {demo && (
          <button
            type="button"
            data-testid="enter-demo"
            disabled={busy}
            className="btn btn-pink mt-6 w-full"
            onClick={() => {
              setBusy(true)
              setError(null)
              void enterDemo().then((result) => {
                if (!result.ok) setError(result.error ?? 'Could not open the sample crew.')
              }).catch(() => setError('Could not open the sample crew.')).finally(() => setBusy(false))
            }}
          >
            Enter the demo city
          </button>
        )}
        {demo && (
          <p className="mt-2 text-center text-xs text-[#f7e7ef]/55">
            Open the sample couple in Lisbon. Your saved local crews and missions are kept.
          </p>
        )}
        <form onSubmit={(event) => void submit(event)} className="mt-8 space-y-3">
          <p className="text-xs uppercase tracking-[0.2em] text-[#f7e7ef]/50">
            {demo ? 'Or open your own file' : 'Email sign in'}
          </p>
          <input
            className="field"
            type="email"
            autoComplete="username"
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <input
            className="field"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={6}
          />
          {error && (
            <p className="text-sm text-[#ff7a18]" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-teal w-full" type="submit" disabled={busy}>
            {mode === 'login' ? 'Log in' : 'Create account'}
          </button>
          <button
            type="button"
            className="w-full text-sm text-[#f7e7ef]/70 underline"
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
          >
            {mode === 'login' ? 'Need a file? Sign up' : 'Already have a file? Log in'}
          </button>
        </form>
      </div>
    </div>
  )
}

function IdentityStep() {
  const saveIdentity = useAppStore((s) => s.saveIdentity)
  const [codename, setCodename] = useState('')
  const [avatar, setAvatar] = useState<string>(AVATARS[0])
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent) {
    event.preventDefault()
    const result = await saveIdentity(codename, avatar)
    if (!result.ok) setError(result.error ?? 'Could not save that codename.')
  }

  return (
    <div className="screen !z-30">
      <form onSubmit={(event) => void save(event)} className="mx-auto max-w-md">
        <p className="text-xs uppercase tracking-[0.28em] text-[#2de2c5]">Call sign</p>
        <h1 className="font-display mt-1 text-6xl text-white">Who’s on the map?</h1>
        <label className="mt-6 block text-sm text-[#f7e7ef]/70" htmlFor="codename">
          Codename
        </label>
        <input
          id="codename"
          className="field mt-2"
          value={codename}
          onChange={(event) => setCodename(event.target.value)}
          placeholder="Rook"
          maxLength={16}
          required
        />
        <p className="mt-5 text-sm text-[#f7e7ef]/70">Avatar</p>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {AVATARS.map((face) => (
            <button
              key={face}
              type="button"
              aria-pressed={avatar === face}
              className={`grid h-12 place-items-center rounded-lg text-2xl ${
                avatar === face ? 'bg-[#ff2d78]' : 'bg-white/5'
              }`}
              onClick={() => setAvatar(face)}
            >
              {safeAvatar(face)}
            </button>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-[#ff7a18]">{error}</p>}
        <button className="btn btn-pink mt-6 w-full" type="submit">
          Lock it in
        </button>
      </form>
    </div>
  )
}

function PairStep() {
  const createNewCrew = useAppStore((s) => s.createNewCrew)
  const joinWithCode = useAppStore((s) => s.joinWithCode)
  const profile = useAppStore((s) => s.profile)
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="screen !z-30">
      <div className="mx-auto max-w-md">
        <p className="text-xs uppercase tracking-[0.28em] text-[#2de2c5]">
          {profile?.codename ?? 'Player'}
        </p>
        <h1 className="font-display mt-1 text-6xl text-white">Build a crew of two</h1>
        <p className="mt-3 text-[#f7e7ef]/75">
          One partner creates the crew. The other joins with a 6-character code. That’s the whole roster.
        </p>
        {error && <p className="mt-4 text-sm text-[#ff7a18]">{error}</p>}
        {!joining ? (
          <div className="mt-6 space-y-3">
            <button
              type="button"
              className="btn btn-pink w-full"
              onClick={() => {
                void createNewCrew().then((result) => {
                  if (!result.ok) setError(result.error ?? 'Could not create the crew.')
                })
              }}
            >
              Create a crew
            </button>
            <button type="button" className="btn btn-ghost w-full" onClick={() => setJoining(true)}>
              Join with a code
            </button>
          </div>
        ) : (
          <form
            className="mt-6 space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void joinWithCode(code).then((result) => {
                if (!result.ok) setError(result.error ?? 'Could not join.')
              })
            }}
          >
            <input
              className="field text-center font-display text-3xl tracking-[0.4em]"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="NEON7X"
              maxLength={6}
              aria-label="Invite code"
            />
            <button className="btn btn-pink w-full" type="submit">
              Join crew
            </button>
            <button type="button" className="btn btn-ghost w-full" onClick={() => setJoining(false)}>
              Back
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
