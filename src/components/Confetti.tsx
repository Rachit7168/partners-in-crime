import { useEffect, useState } from 'react'

const COLORS = ['#ff2d78', '#ff7a18', '#2de2c5', '#c44dff', '#ffc857']

export function Confetti({ token }: { token: number }) {
  const [bits, setBits] = useState<{ id: number; left: number; color: string; delay: number }[]>([])

  useEffect(() => {
    if (!token) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const next = Array.from({ length: 36 }, (_, id) => ({
      id,
      left: Math.random() * 100,
      color: COLORS[id % COLORS.length],
      delay: Math.random() * 0.25,
    }))
    setBits(next)
    const timer = window.setTimeout(() => setBits([]), 1700)
    return () => window.clearTimeout(timer)
  }, [token])

  if (bits.length === 0) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[750]" aria-hidden="true">
      {bits.map((bit) => (
        <span
          key={`${token}-${bit.id}`}
          className="confetti-bit"
          style={{ left: `${bit.left}%`, background: bit.color, animationDelay: `${bit.delay}s` }}
        />
      ))}
    </div>
  )
}
