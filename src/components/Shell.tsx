import { BottomNav } from './BottomNav'
import { Confetti } from './Confetti'
import { MapScreen } from './MapScreen'
import { MissionsScreen } from './MissionsScreen'
import { SettingsScreen } from './SettingsScreen'
import { StatusScreen } from './StatusScreen'
import { Systems } from './Systems'
import { useAppStore } from '../store/useAppStore'

export function Shell() {
  const tab = useAppStore((s) => s.tab)
  const toast = useAppStore((s) => s.toast)
  const celebrate = useAppStore((s) => s.celebrate)
  const error = useAppStore((s) => s.error)

  return (
    <div className="app-root">
      <MapScreen active={tab === 'map'} />
      {tab === 'missions' && <MissionsScreen />}
      {tab === 'status' && <StatusScreen />}
      {tab === 'settings' && <SettingsScreen />}
      <BottomNav />
      <Systems />
      <Confetti token={celebrate} />
      {toast && (
        <div className="pointer-events-none absolute left-1/2 top-44 z-[800] -translate-x-1/2 rounded-full bg-[#ff2d78] px-4 py-2 text-sm font-medium text-[#1a0610] shadow-lg">
          {toast.text}
        </div>
      )}
      {error && (
        <div className="absolute left-3 right-3 top-3 z-[800] rounded-xl bg-[#ff7a18] px-3 py-2 text-sm text-[#1a0610]">
          {error}
        </div>
      )}
    </div>
  )
}
