import type Keycloak from 'keycloak-js'
import { Capacitor } from '@capacitor/core'
import { gatewayOrigin } from './client.ts'

export interface IdentityConfig {
  issuer: string
  origin: string
  factory: string
  clientId: 'omega-hostui'
}
export interface IdentityCredential {
  subject: string
  accessToken: () => Promise<string>
}
export interface IdentitySession {
  config: IdentityConfig
  adapter?: Keycloak
}

// One HTTPS installation serves all three clients. Never accept credentials in a URL.
export function identityConfig(data: unknown): IdentityConfig {
  const c = data as Partial<IdentityConfig> | null
  if (!c || c.clientId !== 'omega-hostui' || !c.origin || !c.factory || !c.issuer) throw Error('Invalid client')
  const host = new URL(c.origin).hostname
  for (const [url, suffix] of [[c.origin, ''], [c.factory, ''], [c.issuer, '/realms/omega']]) {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.hostname !== host || parsed.origin + suffix !== url) {
      throw Error('Invalid identity origin')
    }
  }
  return { clientId: c.clientId, origin: c.origin, issuer: c.issuer, factory: c.factory }
}

export function credentialFor(auth: Pick<Keycloak, 'subject' | 'token' | 'updateToken'>): IdentityCredential {
  const subject = auth.subject
  if (!subject) throw Error('Missing account')
  return { subject, async accessToken() {
    await auth.updateToken(30)
    if (!auth.token || auth.subject !== subject) throw Error('Account changed')
    return auth.token
  } }
}

let startup: Promise<IdentitySession | undefined> | undefined

// React can remount during startup. Consume a single-use code only once per page load.
export function initialize() {
  return startup ??= discover()
}

async function discover(): Promise<IdentitySession | undefined> {
  const native = Capacitor.isNativePlatform()
  if (native && !import.meta.env?.VITE_HOSTUI_API_ORIGIN) return
  const base = gatewayOrigin(native, import.meta.env?.VITE_HOSTUI_API_ORIGIN)
  const response = await fetch(base + '/api/identity', {
    credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5500),
  })
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return
  const config = identityConfig(await response.json())
  if (native || location.origin !== config.origin) return { config }
  const { default: Keycloak } = await import('keycloak-js')
  const adapter = new Keycloak({ url: new URL(config.issuer).origin, realm: 'omega', clientId: config.clientId })
  await adapter.init({ pkceMethod: 'S256', flow: 'standard', responseMode: 'fragment', useNonce: true,
    redirectUri: config.origin + '/', checkLoginIframe: false, logoutMethod: 'POST', scope: 'email profile' })
  return { config, adapter }
}
