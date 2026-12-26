import { QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, expect, it } from 'vitest'

import { getHermesConfigSchema, setApiRequestConnection, setApiRequestProfile } from '@/hermes'
import { queryClient } from '@/lib/query-client'
import { $activeGatewayProfile } from '@/store/profile'
import { $connection } from '@/store/session'

import { HERMES_CONFIG_KEY, hermesConfigKey, useHermesConfigRecord } from './use-config-record'

const previousBridge = window.hermesDesktop
const previousDefaults = queryClient.getDefaultOptions()

afterEach(() => {
  cleanup()
  queryClient.clear()
  queryClient.setDefaultOptions(previousDefaults)
  $connection.set(null)
  $activeGatewayProfile.set('default')
  setApiRequestConnection(null)
  setApiRequestProfile(null)
  window.hermesDesktop = previousBridge
})

it('reads a schema from the gateway and profile named by its query scope', async () => {
  const fields = { 'agent.model': { type: 'string', default: 'laptop-model' } }
  window.hermesDesktop = {
    ...previousBridge,
    api: async request =>
      (request.connectionId === 'laptop' && request.profile === 'research' ? { fields } : { fields: {} }) as never
  }
  setApiRequestConnection('devbox')
  setApiRequestProfile('default')

  const schema = await getHermesConfigSchema({ connectionId: 'laptop', profile: 'research' })

  expect(schema.fields).toEqual(fields)
})

it('keeps an initial config retry on its original gateway after a switch', async () => {
  const laptop = { model: 'laptop' }
  const devbox = { model: 'devbox' }
  let rejectFirst!: (reason: Error) => void
  const firstRead = new Promise<never>((_, reject) => {
    rejectFirst = reject
  })
  let laptopReads = 0
  window.hermesDesktop = {
    ...previousBridge,
    api: async request => {
      if (request.connectionId === 'laptop') {
        if (++laptopReads === 1) {
          return await firstRead
        }

        return laptop as never
      }

      return devbox as never
    }
  }
  queryClient.setDefaultOptions({ queries: { retry: 1, retryDelay: 0 } })

  const switchTo = (connectionId: string) => {
    setApiRequestConnection(connectionId)
    $connection.set({ connectionId, mode: 'remote' } as never)
  }

  switchTo('laptop')
  setApiRequestProfile('default')
  renderHook(() => useHermesConfigRecord('default'), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children)
  })
  await waitFor(() => expect(laptopReads).toBe(1))
  const outgoingQuery = queryClient.getQueryCache().find({ queryKey: hermesConfigKey('default', 'laptop') })!

  const outgoingObserver = new QueryObserver(queryClient, {
    ...outgoingQuery.options,
    queryKey: outgoingQuery.queryKey
  })

  const unsubscribe = outgoingObserver.subscribe(() => undefined)
  await act(async () => {
    switchTo('devbox')
  })
  await act(async () => {
    rejectFirst(new Error('temporary connection failure'))
  })
  await waitFor(() => expect(queryClient.isFetching({ queryKey: HERMES_CONFIG_KEY })).toBe(0))
  unsubscribe()

  expect(queryClient.getQueryData(hermesConfigKey('default', 'laptop'))).toEqual(laptop)
  expect(queryClient.getQueryData(hermesConfigKey('default', 'devbox'))).toEqual(devbox)
})

it('keeps profiles on one gateway separate through an active profile round trip', async () => {
  const records = { research: { model: 'research' }, writer: { model: 'writer' } }
  window.hermesDesktop = {
    ...previousBridge,
    api: async request => records[request.profile as keyof typeof records] as never
  }
  setApiRequestConnection('laptop')
  $connection.set({ connectionId: 'laptop', mode: 'remote' } as never)
  $activeGatewayProfile.set('research')

  const { result } = renderHook(() => useHermesConfigRecord(), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children)
  })

  await waitFor(() => expect(result.current.data).toEqual(records.research))
  const researchWriter = result.current.writeCache
  await act(async () => {
    $activeGatewayProfile.set('writer')
  })
  await waitFor(() => expect(result.current.data).toEqual(records.writer))
  act(() => {
    researchWriter({ model: 'research-late-save' })
  })

  expect(result.current.data).toEqual(records.writer)
  await act(async () => {
    $activeGatewayProfile.set('research')
  })
  await waitFor(() => expect(result.current.data).toEqual(records.research))
  expect(queryClient.getQueryData(hermesConfigKey('writer', 'laptop'))).toEqual(records.writer)
})
