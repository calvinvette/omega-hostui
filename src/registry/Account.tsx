import { useEffect, useRef, useState } from 'react'
import { CircleUserRound, ExternalLink, KeyRound, LogIn, LogOut, X } from 'lucide-react'
import { credentialFor, initialize, type IdentityConfig, type IdentityCredential } from './identity'
import type { Snapshot } from './client'
import './account.css'

export interface AccountState {
  config: IdentityConfig
  signIn?: () => void
  signOut?: () => void
  subject?: string
  name?: string
}

// The adapter and credentials stay in this closure. Context consumers only receive actions.
export function useAccount(connect: (value: IdentityCredential) => void, disconnect: (reason: string) => void) {
  const [account, setAccount] = useState<AccountState>()
  useEffect(() => {
    let active = true
    let forget: (() => void) | undefined
    const reset = () => forget?.()
    const hide = () => { if (document.hidden) reset() }
    void initialize().then(session => {
      if (!session || !active) return
      const { config, adapter } = session
      if (!adapter) { setAccount({ config }); return }
      const signIn = () => {
        void adapter.login().catch(() => disconnect('Unable to open Omega sign-in. Try again.'))
      }
      forget = () => {
        adapter.clearToken()
        setAccount({ config, signIn })
      }
      if (!adapter.authenticated || !adapter.subject || document.hidden) { forget(); return }
      const signOut = () => {
        disconnect('Signing out…')
        void adapter.logout({ redirectUri: config.origin + '/' }).catch(() => {
          reset()
          disconnect('Disconnected here. Sign out of Omega from your account profile.')
        })
      }
      const name = adapter.idTokenParsed?.preferred_username
      setAccount({ config, subject: adapter.subject, name: typeof name === 'string' ? name : 'Omega account', signOut })
      connect(credentialFor(adapter))
    }).catch(() => {
      if (active && /(?:^|[&#])(?:error|code)=/.test(location.hash)) {
        history.replaceState(null, '', location.pathname)
        disconnect('Sign-in could not be verified. Reload to try again.')
      }
    })
    window.addEventListener('pagehide', reset)
    window.addEventListener('offline', reset)
    document.addEventListener('visibilitychange', hide)
    return () => {
      active = false
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('offline', reset)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [connect, disconnect])
  return account
}

export function Account({ account, snapshot }: { account?: AccountState, snapshot?: Snapshot }) {
  const dialog = useRef<HTMLDialogElement>(null)
  if (!account) return null
  const { config, name, subject, signIn, signOut } = account
  if (!subject) {
    return signIn
      ? <button className="omega-access" onClick={signIn} aria-label="Sign in with Omega"><LogIn size={16} /><span>Sign in</span></button>
      : <a className="omega-access" href={config.origin + '/'} aria-label="Open secure HostUI"><ExternalLink size={16} /><span>Secure HostUI</span></a>
  }
  const profile = config.issuer + '/account/'
  return <>
    <button className="omega-access" onClick={() => dialog.current?.showModal()} aria-label="Omega account" aria-haspopup="dialog">
      <CircleUserRound size={18} /><span>{name}</span>
    </button>
    <dialog ref={dialog} className="omega-profile" aria-labelledby="omega-profile-title">
      <header><h2 id="omega-profile-title">Omega account</h2>
        <button className="icon-button" aria-label="Close account" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </header>
      <strong>{name}</strong>
      <small>{subject}</small>
      <section aria-label="Stack access">
        {snapshot?.subject === subject ? <>
          <strong>Stack · {snapshot.principal}</strong>
          <ul>{snapshot.permissions.map(grant => <li key={grant}>{grant}</li>)}</ul>
        </> : <p>Stack access has not been confirmed.</p>}
      </section>
      <a href={profile}>Profile and security <ExternalLink size={15} /></a>
      <a href={profile + 'account-security/linked-accounts'}>Linked accounts <KeyRound size={15} /></a>
      <a href={config.factory + '/'}>Open Factory <ExternalLink size={15} /></a>
      <button onClick={signOut}><LogOut size={15} /> Sign out of Omega</button>
    </dialog>
  </>
}
