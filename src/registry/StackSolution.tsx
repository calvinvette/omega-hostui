import { useMemo } from 'react'
import { Capacitor } from '@capacitor/core'
import { ComponentPanel } from '@omega/hostui-components/Panel'
import type { ComponentPackage, LinkedState } from '@omega/hostui-components'
import { digest, gatewayOrigin, type StackClient } from './client'
import { useSession } from './Session'

function readiness(client: StackClient, revoked: () => void): ComponentPackage {
  return {
    id: 'omega-stack', api: 1, digest,
    mount(element) {
      const controller = new AbortController()
      const check = document.createElement('button')
      check.className = 'primary'
      check.textContent = 'Check pipeline'
      const result = document.createElement('output')
      check.addEventListener('click', async () => {
        check.disabled = true
        result.textContent = ' Checking…'
        try {
          const text = await client.execute(controller.signal)
          if (!controller.signal.aborted) result.textContent = ` ${text}`
        } catch {
          if (!controller.signal.aborted) revoked()
        } finally { check.disabled = false }
      }, { signal: controller.signal })
      element.append(check, result)
      return { update() { /* Workspace-wide action. */ }, dispose: () => controller.abort() }
    },
  }
}

function connectionHint() {
  if (Capacitor.isNativePlatform()) {
    try { gatewayOrigin(true, import.meta.env.VITE_HOSTUI_API_ORIGIN) } catch {
      return 'This app needs an HTTPS gateway configured at build time. You can still explore the sample components below.'
    }
  } else if (import.meta.env.DEV && !import.meta.env.HOSTUI_DEV_GATEWAY) {
    return 'This demo uses local records. Open HostUI through the Stack gateway to connect a registered solution.'
  }
}

export function StackSolution({ state }: { state: LinkedState }) {
  const { connection, account, status, connect, disconnect } = useSession()
  const hint = connectionHint()
  const client = connection?.available ? connection.client : undefined
  const packages = useMemo(() => client ? [readiness(client, () => disconnect('Action unavailable. Reconnect to retry.'))] : [], [client, disconnect])
  return <section className="card">
    <div className="card-head"><h2>Stack registry</h2>{connection && !account && <button onClick={() => disconnect()}>Disconnect</button>}</div>
    {hint && <p className="toolbar">{hint}</p>}
    {account && <div className="toolbar">
      {account.subject ? <><strong>{account.name}</strong>{connection && <span>Stack · {connection.snapshot.principal}</span>}
        <button onClick={account.signOut}>Sign out</button></> : account.signIn
        ? <button onClick={account.signIn}>Connect with Omega</button>
        : <a href={account.config.origin + '/'}>Open secure HostUI to sign in</a>}
    </div>}
    {!connection && !account && !hint && <form className="toolbar" onSubmit={event => {
      event.preventDefault()
      connect(String(new FormData(event.currentTarget).get('token')).trim())
      event.currentTarget.reset()
    }}><label>Access token <input type="password" autoComplete="off" name="token" required /></label><button>Connect</button></form>}
    {status && <div className="toolbar" role="status">{status}</div>}
    {connection?.available && <div className="toolbar"><strong>Omega Stack</strong><ComponentPanel packages={packages} catalog={{
      workspace: 'stack', revision: connection.snapshot.revision,
      entries: [{ id: 'omega-stack', api: 1, digest, approved: true, authorized: true, available: true }],
    }} id="omega-stack" state={{ ...state, workspace: 'stack', selection: [] }} /></div>}
  </section>
}
