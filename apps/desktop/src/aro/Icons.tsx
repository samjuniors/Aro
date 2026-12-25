/**
 * ARO DESIGN SYSTEM â€” ICON SET (desktop port)
 *
 * Self-contained inline SVGs ported from the OLYQA Workbench prototype
 * (src/workbench/components/Icons.tsx). No codicon dependency, no external
 * icon library â€” every glyph is inline `currentColor` line art that
 * inherits text colour, so the aro token classes tint them per theme.
 */

import {
  Archive as PhArchive,
  ArrowClockwise as PhArrowClockwise,
  ArrowCounterClockwise as PhArrowCounterClockwise,
  ArrowLeft as PhArrowLeft,
  ArrowRight as PhArrowRight,
  ArrowsIn as PhArrowsIn,
  ArrowsOut as PhArrowsOut,
  ArrowSquareOut as PhArrowSquareOut,
  ArrowUp as PhArrowUp,
  At as PhAt,
  Bell as PhBell,
  BookOpen as PhBookOpen,
  Brain as PhBrain,
  CalendarBlank as PhCalendarBlank,
  CaretDown as PhCaretDown,
  CaretLeft as PhCaretLeft,
  CaretRight as PhCaretRight,
  Check as PhCheck,
  CircleNotch as PhCircleNotch,
  Clock as PhClock,
  ClockCounterClockwise as PhClockCounterClockwise,
  Cloud as PhCloud,
  CloudArrowDown as PhCloudArrowDown,
  Code as PhCode,
  Coins as PhCoins,
  Columns as PhColumns,
  Command as PhCommand,
  Copy as PhCopy,
  DotsSixVertical as PhDotsSixVertical,
  DotsThree as PhDotsThree,
  Envelope as PhEnvelope,
  Eye as PhEye,
  File as PhFile,
  FilePlus as PhFilePlus,
  Folder as PhFolder,
  FolderOpen as PhFolderOpen,
  GearSix as PhGearSix,
  GitBranch as PhGitBranch,
  GitPullRequest as PhGitPullRequest,
  Globe as PhGlobe,
  type Icon as PhIcon,
  Keyboard as PhKeyboard,
  Laptop as PhLaptop,
  Layout as PhLayout,
  Lightning as PhLightning,
  ListBullets as PhListBullets,
  ListChecks as PhListChecks,
  MagnifyingGlass as PhMagnifyingGlass,
  Microphone as PhMicrophone,
  Monitor as PhMonitor,
  Moon as PhMoon,
  Palette as PhPalette,
  Paperclip as PhPaperclip,
  Pause as PhPause,
  PencilSimple as PhPencilSimple,
  Play as PhPlay,
  Plug as PhPlug,
  Plus as PhPlus,
  Pulse as PhPulse,
  PushPin as PhPushPin,
  PushPinSlash as PhPushPinSlash,
  PuzzlePiece as PhPuzzlePiece,
  Question as PhQuestion,
  Shield as PhShield,
  SidebarSimple as PhSidebarSimple,
  SlidersHorizontal as PhSlidersHorizontal,
  SquaresFour as PhSquaresFour,
  SquareSplitHorizontal as PhSquareSplitHorizontal,
  SquareSplitVertical as PhSquareSplitVertical,
  Stack as PhStack,
  Star as PhStar,
  Stop as PhStop,
  Sun as PhSun,
  TerminalWindow as PhTerminalWindow,
  Trash as PhTrash,
  Tray as PhTray,
  User as PhUser,
  Warning as PhWarning,
  Waveform as PhWaveform,
  X as PhX
} from '@phosphor-icons/react'
import type { SVGProps } from 'react'

import { OLYQA_MARK_BANDS_PATH, OLYQA_MARK_SIGNAL_PATH } from '@/lib/olyqa-mark'
import { cn } from '@/lib/utils'

type P = SVGProps<SVGSVGElement> & { size?: number }

const base = ({ size, ...p }: P) => ({
  width: size ?? 15,
  height: size ?? 15,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': p['aria-label'] || p['aria-labelledby'] ? undefined : true,
  focusable: false,
  ...p
})

/* ------------------------------ core glyphs ------------------------------ */
export const IconMcp = (p: P) => (
  <svg {...base(p)}>
    <rect height="6" rx="1.5" width="6" x="3" y="13.5" />
    <rect height="6" rx="1.5" width="6" x="15" y="13.5" />
    <rect height="6" rx="1.5" width="6" x="9" y="3.5" />
    <path d="M12 9.5V11M6 13.5v-1.2a1.3 1.3 0 0 1 1.3-1.3h9.4a1.3 1.3 0 0 1 1.3 1.3v1.2" />
  </svg>
)

/* ------------------------- brand marks for agents ------------------------ */
type MarkProps = { size?: number; className?: string }

/**
 * The OLYQA mark: bands in the current text colour (so it reads on light and
 * dark surfaces) with the green signal triangle at the centre.
 */
export function LogoMark({ size = 22, className }: MarkProps) {
  return (
    <svg
      aria-label="OLYQA" // i18n-allow: brand logo
      className={className}
      height={size}
      role="img"
      viewBox="0 0 100 100"
      width={size}
    >
      <path d={OLYQA_MARK_BANDS_PATH} fill="currentColor" />
      <path d={OLYQA_MARK_SIGNAL_PATH} fill="var(--color-aro-emerald)" />
    </svg>
  )
}

/** Deterministic two-tone agent avatar mark. */
export function AgentMark({
  glyph,
  from,
  to,
  size = 18,
  className
}: MarkProps & { glyph: string; from: string; to: string }) {
  const id = `am-${glyph}-${from.replace('#', '')}`

  return (
    <svg className={className} height={size} viewBox="0 0 24 24" width={size}>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </linearGradient>
      </defs>
      <rect fill={`url(#${id})`} height="22" opacity="0.18" rx="6.5" width="22" x="1" y="1" />
      <rect
        fill="none"
        height="22"
        opacity="0.75"
        rx="6.5"
        stroke={`url(#${id})`}
        strokeWidth="1.1"
        width="22"
        x="1"
        y="1"
      />
      <text
        fill={`url(#${id})`}
        fontFamily="JetBrains Mono, monospace"
        fontSize="10.5"
        fontWeight="700"
        textAnchor="middle"
        x="12"
        y="16.4"
      >
        {glyph}
      </text>
    </svg>
  )
}

/* ------------------------------- ide marks ------------------------------- */
export function IdeMark({ kind, size = 16, className }: MarkProps & { kind: string }) {
  const map: Record<string, { bg: string; label: string }> = {
    vscode: { bg: '#2ea3ef', label: 'VS' },
    cursor: { bg: '#9b8bff', label: 'CU' },
    windsurf: { bg: '#5ac8a0', label: 'WS' },
    zed: { bg: '#f2b33d', label: 'ZD' },
    jetbrains: { bg: '#ff6b7a', label: 'JB' },
    neovim: { bg: '#46d68f', label: 'NV' },
    emacs: { bg: '#a78bfa', label: 'EM' },
    xcode: { bg: '#5ba8ff', label: 'XC' }
  }

  const m = map[kind] ?? { bg: '#6e7890', label: '??' }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control font-semibold',
        className
      )}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        color: m.bg,
        background: `color-mix(in srgb, ${m.bg} 16%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${m.bg} 40%, transparent)`
      }}
    >
      {m.label}
    </span>
  )
}

export const IconWrapText = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 6h16M4 12h10a3 3 0 1 1 0 6H10m0 0 2.5-2.5M10 18l2.5 2.5M4 18h2" />
  </svg>
)

export const IconPanelClose = (p: P) => (
  <svg {...base(p)}>
    <rect height="16" rx="2.5" width="18" x="3" y="4" />
    <path d="M15 4v16" />
    <path d="m8 9 3 3-3 3" />
  </svg>
)

export const IconChatGpt = (p: P) => (
  <svg {...base(p)} viewBox="0 0 24 24">
    <path
      d="M20.5 10.2a5 5 0 0 0-.4-3.8 5.1 5.1 0 0 0-4.6-2.5 5 5 0 0 0-1.8.3 5 5 0 0 0-3.6-1.6 5.1 5.1 0 0 0-4.8 3.5 5 5 0 0 0-3.3 2.4 5.1 5.1 0 0 0 .5 5.3 5 5 0 0 0 .4 3.8 5.1 5.1 0 0 0 4.6 2.5c.6 0 1.2-.1 1.8-.3a5 5 0 0 0 3.6 1.6 5.1 5.1 0 0 0 4.8-3.5 5 5 0 0 0 3.3-2.4 5.1 5.1 0 0 0-.5-5.3Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <circle cx="12" cy="12" fill="currentColor" r="1.5" stroke="none" />
  </svg>
)

export const IconCodex = (p: P) => (
  <svg {...base(p)} viewBox="0 0 24 24">
    <rect height="18" rx="4" stroke="currentColor" strokeWidth="1.6" width="18" x="3" y="3" />
    <path d="M7 8h10M7 12h6M7 16h8" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
  </svg>
)

export const IconNotion = (p: P) => (
  <svg {...base(p)} viewBox="0 0 24 24">
    <rect height="18" rx="3.5" stroke="currentColor" strokeWidth="1.6" width="18" x="3" y="3" />
    <path d="M8 7v10l8-10v10" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
  </svg>
)

/* ---------------- Phosphor glyphs (MIT), same names and props ---------------- */
// Phosphor draws with fills, so stroke props from the old inline set are dropped.
const ph = (C: PhIcon, mirrored = false) => {
  const Glyph = ({ size, strokeWidth: _w, stroke: _s, ...p }: P) => (
    <C
      aria-hidden={p['aria-label'] ? undefined : true}
      focusable={false}
      mirrored={mirrored}
      size={size ?? 15}
      {...(p as object)}
    />
  )

  return Glyph
}

export const IconPulse = ph(PhPulse)
export const IconBolt = ph(PhLightning)
export const IconTerminal = ph(PhTerminalWindow)
export const IconLayers = ph(PhStack)
export const IconGit = ph(PhGitBranch)
export const IconPalette = ph(PhPalette)
export const IconMonitor = ph(PhMonitor)
export const IconSearch = ph(PhMagnifyingGlass)
export const IconSun = ph(PhSun)
export const IconMoon = ph(PhMoon)
export const IconPlus = ph(PhPlus)
export const IconChevron = ph(PhCaretRight)
export const IconChevronLeft = ph(PhCaretLeft)
export const IconChevronDown = ph(PhCaretDown)
export const IconChevronRight = ph(PhCaretRight)
export const IconCheck = ph(PhCheck)
export const IconX = ph(PhX)
export const IconFile = ph(PhFile)
export const IconFolder = ph(PhFolder)
export const IconFolderOpen = ph(PhFolderOpen)
export const IconBrain = ph(PhBrain)
export const IconShield = ph(PhShield)
export const IconClock = ph(PhClock)
export const IconCoin = ph(PhCoins)
export const IconBranch = ph(PhGitBranch)
export const IconPullRequest = ph(PhGitPullRequest)
export const IconPlay = ph(PhPlay)
export const IconPause = ph(PhPause)
export const IconStop = ph(PhStop)
export const IconUndo = ph(PhArrowCounterClockwise)
export const IconPlug = ph(PhPlug)
export const IconGrid = ph(PhSquaresFour)
export const IconList = ph(PhListBullets)
export const IconStar = ph(PhStar)
export const IconArrowUp = ph(PhArrowUp)
export const IconPaperclip = ph(PhPaperclip)
export const IconAt = ph(PhAt)
export const IconWarning = ph(PhWarning)
export const IconRefresh = ph(PhArrowClockwise)
export const IconEye = ph(PhEye)
export const IconGrip = ph(PhDotsSixVertical)
export const IconZap = ph(PhLightning)
export const IconLayout = ph(PhLayout)
export const IconUser = ph(PhUser)
export const IconBell = ph(PhBell)
export const IconMic = ph(PhMicrophone)
export const IconWave = ph(PhWaveform)
export const IconHelp = ph(PhQuestion)
export const IconGlobe = ph(PhGlobe)
export const IconCode = ph(PhCode)
export const IconCalendar = ph(PhCalendarBlank)
export const IconMail = ph(PhEnvelope)
export const IconBook = ph(PhBookOpen)
export const IconSpinner = ph(PhCircleNotch)
export const IconCopy = ph(PhCopy)
export const IconPencil = ph(PhPencilSimple)
export const IconTrash = ph(PhTrash)
export const IconCommand = ph(PhCommand)
export const IconExternal = ph(PhArrowSquareOut)
export const IconInbox = ph(PhTray)
export const IconArchive = ph(PhArchive)
export const IconPin = ph(PhPushPin)
export const IconUnpin = ph(PhPushPinSlash)
export const IconSummary = ph(PhListChecks)
export const IconSettings = ph(PhGearSix)
export const IconPanelBottom = ph(PhSquareSplitVertical)
export const IconPanelRight = ph(PhSidebarSimple, true)
export const IconPanelLeft = ph(PhSidebarSimple)
export const IconCloudDown = ph(PhCloudArrowDown)
export const IconCloud = ph(PhCloud)
export const IconLaptop = ph(PhLaptop)
export const IconHistory = ph(PhClockCounterClockwise)
export const IconMore = ph(PhDotsThree)
export const IconKeyboard = ph(PhKeyboard)
export const IconSliders = ph(PhSlidersHorizontal)
export const IconFilePlus = ph(PhFilePlus)
export const IconSplitVertical = ph(PhSquareSplitHorizontal)
export const IconMaximize = ph(PhArrowsOut)
export const IconMinimize = ph(PhArrowsIn)
export const IconColumns = ph(PhColumns)
export const IconPuzzle = ph(PhPuzzlePiece)
export const IconArrowLeft = ph(PhArrowLeft)
export const IconArrowRight = ph(PhArrowRight)
