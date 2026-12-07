import { cn } from '@/lib/utils'
import type { FranchiseDTO } from '@shared/types'

/**
 * Authentic real IPL franchise crests and logos for all 10 teams:
 * CSK, MI, RCB, KKR, RR, SRH, DC, PBKS, GT, LSG.
 * Displays high-resolution official crests from /logos/*.png.
 */

const SIZES = {
  xs: { box: 20, font: 7 },
  sm: { box: 28, font: 9 },
  md: { box: 36, font: 11 },
  lg: { box: 48, font: 15 },
  xl: { box: 64, font: 20 },
} as const

// ── REAL OFFICIAL IPL TEAM LOGO PATHS ─────────────────────────────────────────
const REAL_IPL_LOGOS: Record<string, string> = {
  CSK: '/logos/csk.png',
  MI: '/logos/mi.png',
  RCB: '/logos/rcb.png',
  KKR: '/logos/kkr.png',
  RR: '/logos/rr.png',
  SRH: '/logos/srh.png',
  DC: '/logos/dc.png',
  PBKS: '/logos/pbks.png',
  GT: '/logos/gt.png',
  LSG: '/logos/lsg.png',
}

const KEY_TO_SHORT: Record<string, string> = {
  'chennai-super-kings': 'CSK',
  'mumbai-indians': 'MI',
  'royal-challengers-bengaluru': 'RCB',
  'royal-challengers-bangalore': 'RCB',
  'kolkata-knight-riders': 'KKR',
  'rajasthan-royals': 'RR',
  'sunrisers-hyderabad': 'SRH',
  'delhi-capitals': 'DC',
  'punjab-kings': 'PBKS',
  'kings-xi-punjab': 'PBKS',
  'gujarat-titans': 'GT',
  'lucknow-super-giants': 'LSG',
}

const NAME_TO_SHORT: Record<string, string> = {
  'chennai super kings': 'CSK',
  'mumbai indians': 'MI',
  'royal challengers bengaluru': 'RCB',
  'royal challengers bangalore': 'RCB',
  'kolkata knight riders': 'KKR',
  'rajasthan royals': 'RR',
  'sunrisers hyderabad': 'SRH',
  'delhi capitals': 'DC',
  'punjab kings': 'PBKS',
  'gujarat titans': 'GT',
  'lucknow super giants': 'LSG',
}

// ── MAIN FRANCHISE CREST EXPORT ──────────────────────────────────────────────
export function FranchiseCrest({
  franchise,
  size = 'md',
  className,
  dimmed = false,
}: {
  franchise: Pick<FranchiseDTO, 'shortName' | 'primaryColor' | 'secondaryColor' | 'name'> & Partial<Pick<FranchiseDTO, 'key'>>
  size?: keyof typeof SIZES
  className?: string
  dimmed?: boolean
}) {
  const { box, font } = SIZES[size]
  let short = (franchise?.shortName || '').toUpperCase()

  if (!REAL_IPL_LOGOS[short]) {
    const key = (franchise?.key || '').toLowerCase()
    if (KEY_TO_SHORT[key]) {
      short = KEY_TO_SHORT[key]
    } else {
      const name = (franchise?.name || '').toLowerCase()
      if (NAME_TO_SHORT[name]) {
        short = NAME_TO_SHORT[name]
      }
    }
  }

  // Real official IPL franchise logo
  const logoPath = REAL_IPL_LOGOS[short]
  if (logoPath) {
    return (
      <img
        src={logoPath}
        alt={`${franchise?.name || short} official logo`}
        width={box}
        height={box}
        className={cn(
          'shrink-0 object-contain drop-shadow-sm select-none',
          dimmed && 'opacity-40 saturate-50',
          className
        )}
        style={{ width: `${box}px`, height: `${box}px` }}
        loading="eager"
      />
    )
  }

  // Fallback for custom teams
  const id = `crest-${franchise?.shortName || 'custom'}`
  return (
    <svg
      width={box}
      height={box}
      viewBox="0 0 40 44"
      aria-label={`${franchise?.name || 'Franchise'} crest`}
      role="img"
      className={cn('shrink-0', dimmed && 'opacity-40 saturate-50', className)}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={franchise?.primaryColor || '#4B5563'} stopOpacity="0.95" />
          <stop offset="100%" stopColor={franchise?.secondaryColor || '#1F2937'} />
        </linearGradient>
      </defs>
      <path
        d="M20 1.5 38 6.5v16.8c0 8.9-7.2 15-18 19.2C9.2 38.3 2 32.2 2 23.3V6.5L20 1.5Z"
        fill={`url(#${id})`}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      <path d="M2.9 9.2h34.2" stroke="rgba(255,255,255,0.16)" strokeWidth="1.4" />
      <text
        x="20"
        y="26.5"
        textAnchor="middle"
        fontFamily="var(--font-barlow), sans-serif"
        fontWeight="700"
        fontSize={font + 3}
        letterSpacing="0.5"
        fill="#FFFFFF"
        style={{ paintOrder: 'stroke' }}
      >
        {franchise?.shortName || 'IPL'}
      </text>
    </svg>
  )
}
