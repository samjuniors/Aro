import { Box, stringWidth, Text, useStdout } from '@hermes/ink'
import { mix } from '@hermes/shared/color'
import { useEffect, useState } from 'react'
import unicodeSpinners from 'unicode-animations'

import { artWidth, parseRichMarkup, WORDMARK, WORDMARK_WIDTH } from '../banner.js'
import { useT } from '../i18n/useT.js'
import { flat } from '../lib/text.js'
import type { Theme } from '../theme.js'
import type { PanelSection, SessionInfo } from '../types.js'

import { Accordion } from './accordion.js'
import { ShimmerRows } from './loaders.js'

const LOADER_TICK_MS = 120

function InlineLoader({ label, t }: { label: string; t: Theme }) {
  const [tick, setTick] = useState(0)
  const spinner = unicodeSpinners.braille
  const frame = spinner.frames[tick % spinner.frames.length] ?? '⠋'

  useEffect(() => {
    const id = setInterval(() => setTick(n => n + 1), Math.max(LOADER_TICK_MS, spinner.interval))

    return () => clearInterval(id)
  }, [spinner.interval])

  return (
    <Text color={t.color.muted} wrap="truncate">
      <Text color={t.color.accent}>{frame}</Text> {label}
    </Text>
  )
}

export function ArtLines({ lines }: { lines: [string, string][] }) {
  // No `opaque`: the banner is top-level content with nothing behind it, so
  // it never needs the opaque space-fill (that's for absolute overlays). On a
  // transparent terminal (terminal.background #00000000) the fill's "default
  // background" spaces composite to black bars instead of the intended
  // see-through — the reported ugly banner. Glyphs paint fine on their own.
  return (
    <Box flexDirection="column" height={lines.length} width={artWidth(lines)}>
      {lines.map(([c, text], i) => (
        <Text color={c} key={i} wrap="truncate-end">
          {text}
        </Text>
      ))}
    </Box>
  )
}

/** Skin logo if it fits, else the OLYQA wordmark, else the bare name. */
export function Banner({ maxWidth, t }: { maxWidth?: number; t: Theme }) {
  const T = useT().chatBits.branding
  const term = useStdout().stdout?.columns ?? 80
  const cols = Math.max(1, Math.min(term, maxWidth ?? term))
  const custom = t.bannerLogo ? parseRichMarkup(t.bannerLogo) : null

  if (custom && cols >= artWidth(custom) + 2) {
    return (
      <Box marginBottom={1}>
        <ArtLines lines={custom} />
      </Box>
    )
  }

  if (custom || cols < WORDMARK_WIDTH + 2) {
    return (
      <Box marginBottom={1}>
        <Text wrap="truncate-end">
          <Text color={t.color.accent}>{t.brand.icon} </Text>
          <Text bold color={t.color.primary}>
            {t.brand.name}
          </Text>
        </Text>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" marginBottom={1}>
      {WORDMARK.map(([mark, letters]) => (
        <Text key={letters}>
          <Text color={t.color.accent}>{mark}</Text>
          {'  '}
          <Text color={t.color.primary}>{letters}</Text>
        </Text>
      ))}
      <Text color={t.color.muted}>{T.tagline}</Text>
    </Box>
  )
}

// ── Skeleton ─────────────────────────────────────────────────────────
//
// Lazy sections render shimmer rows shaped like the real content (label
// block + value run) instead of a blank gap that pops when data lands.
// Row widths mirror the typical toolsets listing.
const SKELETON_ROWS: readonly (readonly [number, number])[] = [
  [7, 30],
  [7, 9],
  [14, 12],
  [12, 12],
  [7, 7],
  [10, 13]
]

// ── SessionPanel ─────────────────────────────────────────────────────

const SKILLS_MAX = 8
const TOOLSETS_MAX = 8

export function SessionPanel({ info, maxWidth, sid, t }: SessionPanelProps) {
  const T = useT().chatBits.branding
  const term = useStdout().stdout?.columns ?? 100
  const cols = Math.max(20, Math.min(term, maxWidth ?? term))
  const heroLines = t.bannerHero ? parseRichMarkup(t.bannerHero) : null
  const lineBudget = Math.max(12, cols - 6)
  const strip = (s: string) => (s.endsWith('_tools') ? s.slice(0, -6) : s)

  // Hierarchy: labels lead in the label tone; member lists recede in the
  // muted/text midpoint. Anchoring on MUTED (mid-luminance by construction)
  // keeps the fade readable on both poles even when polarity detection is
  // wrong — surface-relative blends go invisible when text is already pale.
  const listFade = mix(t.color.muted, t.color.text, 0.5)

  // ── Local collapse state for each section ──
  const [toolsOpen, setToolsOpen] = useState(false)
  const [skillsOpen, setSkillsOpen] = useState(false)
  const [systemOpen, setSystemOpen] = useState(false)
  const [mcpOpen, setMcpOpen] = useState(false)

  const truncLine = (pfx: string, items: string[]) => {
    let line = ''
    let shown = 0

    for (const item of [...items].sort()) {
      const next = line ? `${line}, ${item}` : item

      if (pfx.length + next.length > lineBudget) {
        return line ? `${line}, …+${items.length - shown}` : `${item}, …`
      }

      line = next
      shown++
    }

    return line
  }

  // ── Collapsible skills section ──
  const skills = info.skills ?? {}
  const skillEntries = Object.entries(skills).sort()
  const skillsTotal = flat(skills).length
  const skillsCatCount = skillEntries.length

  const skillsBody = () => {
    if (info.lazy && skillEntries.length === 0) {
      return <InlineLoader label={T.scanningSkills} t={t} />
    }

    const shown = skillEntries.slice(0, SKILLS_MAX)
    const overflow = skillEntries.length - SKILLS_MAX

    return (
      <>
        {shown.map(([k, vs]) => (
          <Text key={k} wrap="truncate">
            <Text color={t.color.label}>{strip(k)}: </Text>
            <Text color={listFade}>{truncLine(strip(k) + ': ', vs)}</Text>
          </Text>
        ))}
        {overflow > 0 && <Text color={t.color.muted}>{T.moreCategories(overflow)}</Text>}
      </>
    )
  }

  // ── Collapsible tools section ──
  const tools = info.tools ?? {}
  const toolEntries = Object.entries(tools).sort()
  const toolsTotal = flat(tools).length

  // MCP headline counts *connected* servers, not configured-but-disabled ones,
  // so it matches the classic CLI banner (`sum(s.connected)` in
  // hermes_cli/banner.py) and the "connected" label on the collapse toggle.
  const mcpServers = info.mcp_servers ?? []
  const mcpConnected = mcpServers.filter(s => s.connected).length

  const toolsBody = () => {
    if (info.lazy && toolEntries.length === 0) {
      return <ShimmerRows color={listFade} highlight={t.color.label} rows={SKELETON_ROWS} />
    }

    const shown = toolEntries.slice(0, TOOLSETS_MAX)
    const overflow = toolEntries.length - TOOLSETS_MAX

    return (
      <>
        {shown.map(([k, vs]) => (
          <Text key={k} wrap="truncate">
            <Text color={t.color.label}>{strip(k)}: </Text>
            <Text color={listFade}>{truncLine(strip(k) + ': ', vs)}</Text>
          </Text>
        ))}
        {overflow > 0 && <Text color={t.color.muted}>{T.moreToolsets(overflow)}</Text>}
      </>
    )
  }

  // ── Collapsible MCP section ──
  // `tools` is untyped on the generated info contract; coerce for the plural pick.
  const toolCount = (raw: unknown) => {
    const n = Number(raw ?? 0)

    return n === 1 ? T.toolsOne(n) : T.toolsOther(n)
  }

  const mcpBody = () => (
    <>
      {(info.mcp_servers ?? []).map(s => (
        <Text key={s.name} wrap="truncate">
          <Text color={t.color.muted}>{`  ${s.name} `}</Text>
          <Text color={t.color.muted}>{`[${s.transport}]`}</Text>
          <Text color={t.color.muted}>: </Text>
          {s.connected ? (
            <Text color={t.color.text}>{toolCount(s.tools)}</Text>
          ) : s.disabled || s.status === 'disabled' ? (
            <Text color={t.color.muted}>{T.disabled}</Text>
          ) : s.status === 'connecting' ? (
            <Text color={t.color.warn}>{T.connecting}</Text>
          ) : s.status === 'lazy' ? (
            // Registered from the schema cache, process not spawned yet: its tools are callable.
            <Text color={t.color.text}>
              {toolCount(s.tools)} <Text color={t.color.muted}>{T.lazy}</Text>
            </Text>
          ) : s.status === 'configured' ? (
            <Text color={t.color.muted}>{T.configured}</Text>
          ) : (
            <Text color={t.color.error}>{T.failed}</Text>
          )}
        </Text>
      ))}
    </>
  )

  // ── System prompt body ──
  const sysPromptLen = (info.system_prompt ?? '').length

  const systemBody = () => {
    if (sysPromptLen === 0) {
      return <Text color={t.color.muted}>{T.noSystemPrompt}</Text>
    }

    return <Text color={t.color.muted}>{info.system_prompt}</Text>
  }

  // Lazy boot: never print "(0)" while counts load.
  const loadedCount = (n: number) => (info.lazy && !n ? undefined : n)

  const facts: [string, string][] = [
    [T.modelLabel, (info.model ?? '').split('/').pop() ?? ''],
    [T.folderLabel, info.cwd || process.cwd()],
    [T.sessionLabel, sid ?? '']
  ]

  const factW = Math.max(...facts.map(([label]) => stringWidth(label))) + 2

  return (
    <Box flexDirection="column" marginBottom={1} width={cols}>
      {heroLines && cols >= artWidth(heroLines) ? (
        <Box marginBottom={1}>
          <ArtLines lines={heroLines} />
        </Box>
      ) : null}

      {facts.map(([label, value]) =>
        value ? (
          <Box key={label}>
            <Box flexShrink={0} width={factW}>
              <Text color={t.color.muted}>{label}</Text>
            </Box>
            <Text color={t.color.text} wrap="truncate-middle">
              {value}
            </Text>
          </Box>
        ) : null
      )}

      <Box flexDirection="column" marginTop={1}>
        <Accordion
          count={loadedCount(toolsTotal)}
          onToggle={() => setToolsOpen(v => !v)}
          open={toolsOpen}
          t={t}
          title={T.availableTools}
        >
          <Box flexDirection="column" paddingLeft={2}>
            {toolsBody()}
          </Box>
        </Accordion>

        <Accordion
          count={loadedCount(skillsTotal)}
          onToggle={() => setSkillsOpen(v => !v)}
          open={skillsOpen}
          suffix={
            skillsCatCount > 0
              ? skillsCatCount === 1
                ? T.inCategoriesOne(skillsCatCount)
                : T.inCategoriesOther(skillsCatCount)
              : undefined
          }
          t={t}
          title={T.availableSkills}
        >
          <Box flexDirection="column" paddingLeft={2}>
            {skillsBody()}
          </Box>
        </Accordion>

        {mcpServers.length > 0 && (
          <Accordion
            count={mcpConnected}
            onToggle={() => setMcpOpen(v => !v)}
            open={mcpOpen}
            suffix={T.connected}
            t={t}
            title={T.mcpServers}
          >
            {mcpBody()}
          </Accordion>
        )}

        {sysPromptLen > 0 && (
          <Accordion
            onToggle={() => setSystemOpen(v => !v)}
            open={systemOpen}
            suffix={T.charsSuffix(sysPromptLen.toLocaleString())}
            t={t}
            title={T.systemPrompt}
          >
            <Box paddingLeft={2}>{systemBody()}</Box>
          </Accordion>
        )}
      </Box>

      <Box marginTop={1}>
        <Text color={t.color.muted} wrap="truncate-end">
          {[T.helpHint, info.version && info.version !== 'unknown' ? `v${info.version}` : '', info.release_date]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Box>

      {typeof info.update_behind === 'number' && info.update_behind > 0 && (
        <Text bold color={t.color.warn}>
          {info.update_behind === 1 ? T.commitsBehindOne(info.update_behind) : T.commitsBehindOther(info.update_behind)}
          <Text bold={false} color={t.color.warn} dimColor>
            {T.runPrefix}
          </Text>
          <Text bold color={t.color.warn}>
            {info.update_command || 'olyqa update'}
          </Text>
          <Text bold={false} color={t.color.warn} dimColor>
            {T.toUpdate}
          </Text>
        </Text>
      )}

      {info.install_warning && (
        <Text bold color={t.color.warn} wrap="wrap">
          ! {info.install_warning}
        </Text>
      )}
    </Box>
  )
}

export function Panel({ sections, t, title }: PanelProps) {
  return (
    <Box borderColor={t.color.border} borderStyle="round" flexDirection="column" paddingX={2} paddingY={1}>
      <Box marginBottom={1}>
        <Text bold color={t.color.primary}>
          {title}
        </Text>
      </Box>

      {sections.map((sec, si) => (
        <Box flexDirection="column" key={si} marginTop={si > 0 ? 1 : 0}>
          {sec.title && (
            <Text bold color={t.color.label}>
              {sec.title}
            </Text>
          )}

          {sec.rows?.map(([k, v], ri) => (
            <Text key={ri} wrap="truncate">
              <Text color={t.color.muted}>{k.padEnd(20)}</Text>
              <Text color={t.color.text}>{v}</Text>
            </Text>
          ))}

          {sec.items?.map((item, ii) => (
            <Text color={t.color.text} key={ii} wrap="truncate">
              {item}
            </Text>
          ))}

          {sec.text && <Text color={t.color.muted}>{sec.text}</Text>}
        </Box>
      ))}
    </Box>
  )
}

interface PanelProps {
  sections: PanelSection[]
  t: Theme
  title: string
}

interface SessionPanelProps {
  info: SessionInfo
  maxWidth?: number
  sid?: string | null
  t: Theme
}
