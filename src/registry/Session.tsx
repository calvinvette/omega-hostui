import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAccount, type AccountState } from './Account'
import type { IdentityCredential } from './identity'
import { Capacitor } from '@capacitor/core'
import { askVisible, askVisibility } from '../ask/window'
import { App as NativeApp } from '@capacitor/app'
import { compatible, stackClient, type Snapshot, type StackClient } from './client'

interface Connection {
  client: StackClient
  snapshot: Snapshot
  available: boolean
}
interface Session {
  account?: AccountState
  connection?: Connection
  status: string
  epoch: number
  connect: (token: string) => void
  disconnect: (message?: string) => void
}
const SessionContext = createContext<Session | null>(null)
export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw Error('Session provider missing')
  return session
}

interface ToolContext {
  registerTool(tool: { name: string; description: string; inputSchema: object; execute: () => Promise<unknown> }): void
  unregisterTool(name: string): void
}

function useReadinessTool(client?: StackClient) {
  useEffect(() => {
    const context = (navigator as Navigator & { modelContext?: ToolContext }).modelContext
    if (!context || !client) return
    const name = 'omega_stack_readiness'
    const controller = new AbortController()
    try {
      context.registerTool({
        name, description: 'Check Omega Stack pipeline readiness',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        async execute() {
          try {
            const text = await client.execute(controller.signal)
            return { content: [{ type: 'text', text }] }
          } catch {
            return { isError: true, content: [{ type: 'text', text: 'Action unavailable' }] }
          }
        },
      })
    } catch { return }
    return () => {
      controller.abort()
      try { context.unregisterTool(name) } catch { /* The browser may have closed the tool context. */ }
    }
  }, [client])
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [connection, setConnection] = useState<Connection>()
  const [epoch, setEpoch] = useState(0)
  const [status, setStatus] = useState('')
  const pending = useRef<AbortController | null>(null)
  const disconnect = useCallback((message = 'Disconnected') => {
    pending.current?.abort()
    pending.current = null
    setConnection(undefined)
    setStatus(message)
    setEpoch(previous => previous + 1)
  }, [])
  useReadinessTool(connection?.available ? connection.client : undefined)
  useEffect(() => {
    const reset = () => { if (pending.current) disconnect('Reconnect to verify access.') }
    const hide = () => { if (document.hidden && !askVisible()) reset() }
    const listener = Capacitor.isNativePlatform()
      ? NativeApp.addListener('appStateChange', ({ isActive }) => { if (!isActive) reset() }).catch(() => undefined)
      : undefined
    window.addEventListener('pagehide', reset)
    window.addEventListener('offline', reset)
    document.addEventListener('visibilitychange', hide)
    askVisibility.addEventListener('change', hide)
    return () => {
      pending.current?.abort()
      void listener?.then(handle => handle?.remove()).catch(() => undefined)
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('offline', reset)
      document.removeEventListener('visibilitychange', hide)
      askVisibility.removeEventListener('change', hide)
    }
  }, [disconnect])

  const connect = useCallback((token: string | IdentityCredential) => {
    if (!token) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    let client: StackClient
    try {
      client = stackClient(token, controller.signal)
    } catch {
      disconnect('This app needs an HTTPS gateway configured at build time.')
      return
    }
    let last: Snapshot | undefined
    let peerRevision = -1
    let peerGrants = ''
    let timer: number
    setStatus('Connecting…')
    controller.signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
    async function refresh() {
      try {
        const snapshot = await client.discover()
        if (controller.signal.aborted) return
        if (last && (last.subject !== snapshot.subject || last.principal !== snapshot.principal || last.askScope !== snapshot.askScope ||
          snapshot.revision < last.revision ||
            JSON.stringify(last.permissions) !== JSON.stringify(snapshot.permissions) ||
            JSON.stringify(last.demoRecordIds) !== JSON.stringify(snapshot.demoRecordIds))) {
          disconnect('Access changed. Reconnect to verify access.')
          return
        }
        if (snapshot.peers) {
          const { revision, entries } = snapshot.peers
          const grants = JSON.stringify(entries)
          if (revision < peerRevision || (revision === peerRevision && peerGrants !== grants)) {
            snapshot.peers = undefined
            peerGrants = ''
          } else {
            if (revision === peerRevision && last?.peers) snapshot.peers = last.peers
            peerRevision = revision
            peerGrants = grants
          }
        }
        const available = snapshot.permissions.includes('stack.execute') && compatible(snapshot)
        if (!last) setEpoch(previous => previous + 1)
        if (last) snapshot.demoRecordIds = last.demoRecordIds
        if (JSON.stringify(snapshot) !== JSON.stringify(last)) setConnection({ client, snapshot, available })
        setStatus(available ? 'Registered' : 'Connected · No approved solution available')
        last = snapshot
        timer = window.setTimeout(refresh, 5000)
      } catch {
        if (!controller.signal.aborted) disconnect(typeof token === 'string' ? 'Access unavailable. Reconnect to retry.'
          : 'Stack access unavailable. Check your role or sign in again.')
      }
    }
    void refresh()
  }, [disconnect])
  const account = useAccount(connect, disconnect)
  return <SessionContext.Provider value={{ account, connection, status, epoch, connect, disconnect }}>{children}</SessionContext.Provider>
}
