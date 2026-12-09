import { GearIcon, JobsIcon, MapIcon, StatusIcon } from './Icons'
import type { TabId } from '../lib/types'
import { useAppStore } from '../store/useAppStore'

const TABS: { id: TabId; label: string; icon: typeof MapIcon; test: string }[] = [
  { id: 'map', label: 'Map', icon: MapIcon, test: 'nav-map' },
  { id: 'missions', label: 'Missions', icon: JobsIcon, test: 'nav-missions' },
  { id: 'status', label: 'Status', icon: StatusIcon, test: 'nav-status' },
  { id: 'settings', label: 'Settings', icon: GearIcon, test: 'nav-settings' },
]

export function BottomNav() {
  const tab = useAppStore((s) => s.tab)
  const openTab = useAppStore((s) => s.openTab)
  return (
    <nav
      className="absolute inset-x-0 bottom-0 z-40 flex border-t border-white/10 bg-[#10060d]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      aria-label="Primary"
    >
      {TABS.map((item) => {
        const Icon = item.icon
        const current = tab === item.id
        return (
          <button
            key={item.id}
            type="button"
            data-testid={item.test}
            className="nav-btn"
            aria-current={current ? 'page' : undefined}
            onClick={() => openTab(item.id)}
          >
            <Icon />
            {item.label}
            <span className="mark" />
          </button>
        )
      })}
    </nav>
  )
}
