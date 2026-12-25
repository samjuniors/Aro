import { Box, Text, useInput, useStdout } from '@hermes/ink'
import { useEffect, useRef, useState } from 'react'

import { applySkin, currentSkin } from '../app/createGatewayEventHandler.js'
import type { GatewayClient } from '../gatewayClient.js'
import type { ConfigGetValueResponse, GatewaySkin } from '../gatewayTypes.js'
import { useT } from '../i18n/useT.js'
import { rpcErrorMessage } from '../lib/rpc.js'
import type { Theme } from '../theme.js'

import { OverlayHint, windowItems } from './overlayControls.js'
import { chipRowProps, clampOverlayWidth } from './overlayPrimitives.js'

const VISIBLE = 9

/** Repaints the whole app as the cursor moves. Closing any way but Enter puts the old theme back. */
export function ThemePicker({ gw, maxWidth, onClose, t }: ThemePickerProps) {
  const { theme: P, common: C } = useT().pickers
  const [skins, setSkins] = useState<GatewaySkin[]>([])
  const [active, setActive] = useState('')
  const [idx, setIdx] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const revert = useRef(currentSkin())
  const { stdout } = useStdout()
  const width = clampOverlayWidth(Math.min(78, (stdout?.columns ?? 80) - 6), maxWidth)

  useEffect(() => {
    gw.request<ConfigGetValueResponse>('config.get', { key: 'skins' })
      .then(r => {
        const list = r.skins ?? []

        setSkins(list)
        setActive(r.value ?? '')
        setIdx(
          Math.max(
            0,
            list.findIndex(s => s.name === r.value)
          )
        )
      })
      .catch((e: unknown) => setErr(rpcErrorMessage(e)))

    return () => {
      if (revert.current) {
        applySkin(revert.current)
      }
    }
  }, [gw])

  const move = (delta: number) => {
    const next = Math.max(0, Math.min(skins.length - 1, idx + delta))

    if (next !== idx) {
      setIdx(next)
      applySkin(skins[next]!)
    }
  }

  const save = (skin: GatewaySkin) => {
    setBusy(true)
    gw.request('config.set', { key: 'skin', value: skin.name })
      .then(() => {
        revert.current = null
        onClose()
      })
      .catch((e: unknown) => {
        setErr(rpcErrorMessage(e))
        setBusy(false)
      })
  }

  useInput((_input, key) => {
    if (busy) {
      return
    }

    if (key.escape) {
      return onClose()
    }

    if (key.upArrow) {
      return move(-1)
    }

    if (key.downArrow) {
      return move(1)
    }

    if (key.return && skins[idx]) {
      save(skins[idx])
    }
  })

  const { items, offset } = windowItems(skins, idx, VISIBLE)
  const nameW = Math.max(0, ...skins.map(s => (s.name ?? '').length)) + 2

  return (
    <Box flexDirection="column" width={width}>
      <Text bold color={t.color.primary}>
        {P.title}
      </Text>

      {offset > 0 && <Text color={t.color.muted}>{C.moreAbove(offset)}</Text>}

      {items.map((skin, i) => {
        const at = offset + i === idx

        return (
          <Text color={t.color.muted} {...chipRowProps(t, at)} key={skin.name} wrap="truncate-end">
            {at ? '▸ ' : '  '}
            {skin.name === active ? '● ' : '  '}
            {(skin.name ?? '').padEnd(nameW)}
            {skin.description}
          </Text>
        )
      })}

      {offset + VISIBLE < skins.length && (
        <Text color={t.color.muted}>{C.moreBelow(skins.length - offset - VISIBLE)}</Text>
      )}

      {skins.length ? (
        <Box flexDirection="column" marginTop={1}>
          <Text backgroundColor={t.color.diffRemoved} color={t.color.diffRemovedWord}>
            {P.sampleRemoved.padEnd(width)}
          </Text>
          <Text backgroundColor={t.color.diffAdded} color={t.color.diffAddedWord}>
            {P.sampleAdded.padEnd(width)}
          </Text>
          <Text>
            <Text color={t.color.ok}>● ok </Text>
            <Text color={t.color.warn}>● warn </Text>
            <Text color={t.color.error}>● error </Text>
            <Text color={t.color.accent}>● accent </Text>
            <Text color={t.color.shellDollar}>● shell</Text>
          </Text>
        </Box>
      ) : null}

      {err ? <Text color={t.color.error}>{C.error(err)}</Text> : null}

      <Box marginTop={1}>
        <OverlayHint t={t}>{busy ? P.saving : skins.length ? P.hint : err ? P.escHint : P.loading}</OverlayHint>
      </Box>
    </Box>
  )
}

interface ThemePickerProps {
  gw: GatewayClient
  maxWidth?: number
  onClose: () => void
  t: Theme
}
