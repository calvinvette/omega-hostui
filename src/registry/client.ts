import type { IdentityCredential } from './identity.ts'
import { Capacitor } from '@capacitor/core'
import { askBase, askService } from '../ask/service.ts'
import { peerClient, type PeerCatalog } from './peers.ts'

export const digest = 'sha256:88399e34e4c249997887d8e2af0509c36a90ff19162c7ae88b409ec73c34b747'

export interface Snapshot {
  workspace: 'stack'
  revision: number
  principal: string
  subject?: string
  askScope?: string
  permissions: string[]
  entries: unknown[]
  demoRecordIds: string[]
  peers?: PeerCatalog
}

export function compatible(data: unknown): boolean {
  if (!data || typeof data !== 'object' || !('workspace' in data) || data.workspace !== 'stack' ||
      !('entries' in data) || !Array.isArray(data.entries)) return false
  const matches = data.entries.filter(entry => entry?.id === 'omega-stack')
  const entry = matches[0]
  return matches.length === 1 && entry.api === 1 && entry.version === '1.0.0' &&
    entry.approved !== false && entry.available !== false && entry.authorized !== false &&
    entry.digest === digest && entry.action === 'pipeline.readiness'
}

export function parseSnapshot(value: unknown): Snapshot {
  const data = value as Partial<Snapshot> | null
  if (!data || data.workspace !== 'stack' || typeof data.principal !== 'string' || !data.principal ||
      typeof data.revision !== 'number' || !Number.isSafeInteger(data.revision) || data.revision < 0 ||
      !Array.isArray(data.entries) || !Array.isArray(data.permissions) || !data.permissions.every(item => typeof item === 'string')) {
    throw Error('Invalid registry response')
  }
  if (data.subject !== undefined && (typeof data.subject !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.subject))) throw Error('Invalid account')
  if (data.askScope !== undefined && (typeof data.askScope !== 'string' ||
      !/^[a-f0-9]{64}$/.test(data.askScope))) throw Error('Invalid AskΩ scope')
  const ids = data.demoRecordIds ?? []
  if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string')) throw Error('Invalid record scope')
  return { workspace: data.workspace, revision: data.revision, principal: data.principal,
    ...(data.subject ? { subject: data.subject } : {}),
    ...(data.askScope ? { askScope: data.askScope } : {}),
    demoRecordIds: [...new Set(ids)].sort(), entries: data.entries, permissions: [...new Set(data.permissions)].sort() }
}

export type StackClient = ReturnType<typeof stackClient>

// The installed app serves local assets. Only a build-time HTTPS origin may receive its bearer token.
export function gatewayOrigin(native: boolean, configured?: string): string {
  if (!native) return ''
  if (!configured || !/^https:\/\/[^/\\?#@\s]+\/?$/.test(configured)) throw Error('Invalid native gateway')
  return new URL(configured).origin
}

// The credential never crosses the component boundary. Only fixed routes are callable.
export function stackClient(token: string | IdentityCredential, signal: AbortSignal) {
  const origin = gatewayOrigin(Capacitor.isNativePlatform(), import.meta.env?.VITE_HOSTUI_API_ORIGIN)
  const request = async (path: string, method = 'GET', payload?: unknown, caller?: AbortSignal) => {
    signal.throwIfAborted()
    caller?.throwIfAborted()
    const signals = [signal, AbortSignal.timeout(path === `${askBase}/turns` ? 75000 : 8000)]
    if (caller) signals.push(caller)
    const bearer = typeof token === 'string' ? token : await token.accessToken()
    for (const current of signals) current.throwIfAborted()
    const response = await fetch(origin + path, {
      method, headers: { Authorization: `Bearer ${bearer}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      body: payload ? JSON.stringify(payload) : undefined, credentials: 'omit', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any(signals),
    })
    if (!response.ok) throw new GatewayError(response.status)
    const result: unknown = await response.json()
    signal.throwIfAborted()
    caller?.throwIfAborted()
    return result
  }
  const views = '/v1/workspaces/demo/views'
  const peers = peerClient(request)
  return {
    peers,
    ask: askService(request),
    async discover() {
      const snapshot = parseSnapshot(await request('/v1/workspaces/stack/solutions'))
      if (typeof token !== 'string' && snapshot.subject !== token.subject) throw Error('Account changed')
      if (snapshot.permissions.includes('reference.read')) {
        try { snapshot.peers = await peers.discover() } catch { signal.throwIfAborted() }
      }
      return snapshot
    },
    async execute(caller?: AbortSignal) {
      try {
        const data = await request('/api/solutions/omega-stack/pipeline.readiness', 'GET', undefined, caller)
        if (data && typeof data === 'object' && 'status' in data && data.status === 'ok') return 'Pipeline ready'
        throw Error('Unrecognized readiness result')
      } catch (error) {
        if (error instanceof GatewayError && error.status === 503) return 'Pipeline unavailable'
        throw error
      }
    },
    listViews: () => request(views),
    saveView: (view: unknown) => request(views, 'POST', view),
    shareView: (id: string, version: number, shared: boolean) => request(`${views}/${encodeURIComponent(id)}/share`, 'POST', { shared, version }),
    removeView: (id: string, version: number) => request(`${views}/${encodeURIComponent(id)}`, 'DELETE', { version }),
    openView: (id: string) => request(`${views}/${encodeURIComponent(id)}`),
    locations: (caller?: AbortSignal) => request('/v1/workspaces/demo/locations', 'GET', undefined, caller),
    run: (caller?: AbortSignal) => request('/v1/workspaces/demo/runs/R1', 'GET', undefined, caller),
    errors: (caller?: AbortSignal) => request('/v1/workspaces/demo/errors', 'GET', undefined, caller),
    notifications: (caller: AbortSignal, change?: { enabled: boolean } | { replay: 'ev-45' }) =>
      request('/v1/workspaces/demo/notifications', change ? 'POST' : 'GET', change, caller),
    resolveTask: (eventId: string, caller?: AbortSignal) =>
      request(`/v1/workspaces/demo/errors/${encodeURIComponent(eventId)}/airflow`, 'GET', undefined, caller),
  }
}

class GatewayError extends Error {
  status: number
  constructor(status: number) {
    super('Request unavailable')
    this.status = status
  }
}
