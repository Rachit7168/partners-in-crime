import { Component, useEffect, type ReactNode } from 'react'
import { Onboarding, Splash } from './components/Onboarding'
import { Shell } from './components/Shell'
import { useAppStore } from './store/useAppStore'

export default function App() {
  const ready = useAppStore((s) => s.ready)
  const userId = useAppStore((s) => s.userId)
  const profile = useAppStore((s) => s.profile)
  const crew = useAppStore((s) => s.crew)
  const boot = useAppStore((s) => s.boot)

  useEffect(() => {
    void boot()
  }, [boot])

  let screen: ReactNode
  if (!ready) screen = <Splash />
  else if (!userId) screen = <Onboarding step="auth" />
  else if (!profile?.codename) screen = <Onboarding step="identity" />
  else if (!crew) screen = <Onboarding step="pair" />
  else screen = <Shell />

  return (
    <ErrorBoundary>
      <div className={screen && ready && userId && profile?.codename && crew ? '' : 'app-root'}>{screen}</div>
    </ErrorBoundary>
  )
}

class ErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null }

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : 'The city glitched.' }
  }

  render() {
    if (this.state.message) {
      return (
        <div className="app-root grid place-items-center p-6 text-center">
          <div>
            <h1 className="font-display text-5xl text-white">Signal lost</h1>
            <p className="mt-2 text-[#f7e7ef]/70">{this.state.message}</p>
            <button type="button" className="btn btn-pink mt-4" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
