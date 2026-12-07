'use client'

import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

interface BurstParticle {
  id: number
  x: number
  y: number
  rotate: number
  scale: number
  delay: number
  duration: number
  width: number
  height: number
  isCircle: boolean
  colorIdx: number
}

// Deterministic multi-wave radial burst trajectories (no Math.random in render).
const PARTICLES: BurstParticle[] = Array.from({ length: 34 }, (_, i) => {
  const wave = i < 20 ? 0 : 1
  const idx = wave === 0 ? i : i - 20
  const count = wave === 0 ? 20 : 14
  const angle = (idx / count) * Math.PI * 2 + (wave === 1 ? 0.22 : (i % 3) * 0.08)
  const radius = wave === 0 ? 115 + ((i * 29) % 105) : 75 + ((i * 23) % 75)
  const x = Math.round(Math.cos(angle) * radius * 1.35)
  const y = Math.round(Math.sin(angle) * radius * 0.85 - (wave === 0 ? 12 : 4))
  return {
    id: i,
    x,
    y,
    rotate: ((i * 97) % 360) - 180,
    scale: 0.75 + ((i % 4) * 0.2),
    delay: wave === 0 ? (i % 4) * 0.02 : 0.14 + (i % 3) * 0.025,
    duration: wave === 0 ? 0.85 + (i % 3) * 0.1 : 0.75 + (i % 2) * 0.12,
    width: i % 5 === 0 ? 8 : 10,
    height: i % 5 === 0 ? 8 : 5,
    isCircle: i % 5 === 0,
    colorIdx: i % 4,
  }
})

/**
 * GPU-composited stadium blast celebration shown when a lot is server-confirmed SOLD.
 * Combines team colors with trophy gold and volt accents; disabled under reduced motion.
 */
export function SoldCelebration({
  primaryColor,
  secondaryColor,
}: {
  primaryColor?: string
  secondaryColor?: string
}) {
  const reduceMotion = useReducedMotion()

  const palette = useMemo(
    () => [
      primaryColor || '#EAB308',
      '#F5B82E',
      '#C8F53B',
      secondaryColor && secondaryColor !== '#000000' ? secondaryColor : '#FFFFFF',
    ],
    [primaryColor, secondaryColor]
  )

  if (reduceMotion) return null

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Radial stadium flash */}
      <motion.div
        initial={{ opacity: 0.9, scale: 0.45 }}
        animate={{ opacity: 0, scale: 1.9 }}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        className="absolute left-1/2 top-1/2 size-48 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: `radial-gradient(circle, ${palette[0]}55 0%, ${palette[1]}28 45%, transparent 72%)`,
        }}
      />

      {/* Dual shockwave rings */}
      <motion.div
        initial={{ opacity: 0.85, scale: 0.2 }}
        animate={{ opacity: 0, scale: 2.3 }}
        transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
        className="absolute left-1/2 top-1/2 size-36 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
        style={{ borderColor: palette[1] }}
      />
      <motion.div
        initial={{ opacity: 0.7, scale: 0.2 }}
        animate={{ opacity: 0, scale: 2.6 }}
        transition={{ duration: 0.85, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="absolute left-1/2 top-1/2 size-36 -translate-x-1/2 -translate-y-1/2 rounded-full border"
        style={{ borderColor: palette[0] }}
      />

      {/* Confetti / spark particles */}
      {PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.2, rotate: 0 }}
          animate={{
            opacity: [1, 1, 0],
            x: p.x,
            y: p.y,
            scale: [0.3, p.scale, 0.5],
            rotate: p.rotate,
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{
            width: p.width,
            height: p.height,
            borderRadius: p.isCircle ? '9999px' : '2px',
            backgroundColor: palette[p.colorIdx],
          }}
        />
      ))}
    </div>
  )
}
