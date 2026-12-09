type IconProps = { className?: string }

export function MapIcon({ className }: IconProps) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 4 3 6.5V20l6-2.5L15 20l6-2.5V4L15 6.5 9 4Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M9 4v13.5M15 6.5V20" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

export function JobsIcon({ className }: IconProps) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 4h9l3 3v13H6V4Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M15 4v4h4M8 12h8M8 16h5" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

export function StatusIcon({ className }: IconProps) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 3 2.2 4.6L19 8.2l-3.5 3.4.8 4.9L12 14.8 7.7 16.5l.8-4.9L5 8.2l4.8-.6L12 3Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

export function GearIcon({ className }: IconProps) {
  return (
    <svg className={className} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

export function Star({ on }: { on: boolean }) {
  return (
    <svg className={on ? 'star on' : 'star off'} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m12 2.8 2.4 5.2 5.6.7-4.1 3.8 1.1 5.5L12 15.4 7 18l1.1-5.5L4 8.7l5.6-.7L12 2.8Z"
        fill="currentColor"
      />
    </svg>
  )
}
