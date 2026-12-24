import type { Catalog } from '@omega/hostui-components'

// The build pins these example releases independently of discovery. Keep all
// navigation and fetch paths local, even when a snapshot advertises a URL.
export const releases = {
  court: {
    id: 'omega-court-research', action: 'court.cases.open.v1',
    digest: 'sha256:107964f4c2783a81ba891966a050e6982b23f4239ec87d652543bd1abcaed3ae',
  },
  messages: {
    id: 'omega-message-analysis', action: 'messages.timeline.open.v1',
    digest: 'sha256:00704c58ed036289b4328c2c41166bb745d93f7f99884bb164cedfedc5b2b5d6',
  },
} as const

export type Peer = keyof typeof releases
export type PeerCatalog = Catalog & { workspace: 'W1' }
export interface Query { participantRef?: string; from: string; to: string }
export interface Launch extends Query { target: Peer; revision: number }
export interface PeerRecord { ref: string; name: string; participantRef: string; at: string; title: string; mapped: boolean }

export function peerCatalog(raw: unknown): PeerCatalog {
  const data = raw as { workspace?: string; revision: number; entries?: unknown[] } | null
  if (data?.workspace !== 'W1' || !Number.isSafeInteger(data.revision) || data.revision < 0 || !Array.isArray(data.entries)) {
    throw Error('Invalid solution snapshot')
  }
  const entries: Catalog['entries'][number][] = []
  for (const release of Object.values(releases)) {
    const matches = data.entries.filter((item): item is Record<string, unknown> =>
      !!item && typeof item === 'object' && 'id' in item && item.id === release.id)
    const entry = matches[0]
    if (matches.length === 1 && entry.api === 1 && entry.version === '1.0.0' && entry.action === release.action &&
        entry.digest === release.digest && entry.authorized !== false && entry.approved !== false && entry.available !== false) {
      entries.push({ ...release, api: 1, approved: true, available: true, authorized: true })
    }
  }
  return { workspace: 'W1', revision: data.revision, entries }
}

export function hasPeer(catalog: PeerCatalog | undefined, peer: Peer) {
  return catalog?.entries.some(item => item.id === releases[peer].id) ?? false
}

const base = '/v1/workspaces/W1/'
type Request = (path: string, method?: string, payload?: unknown, caller?: AbortSignal) => Promise<unknown>

function validRecord(row: PeerRecord, query: Query) {
  return row && typeof row.ref === 'string' && typeof row.name === 'string' && typeof row.title === 'string' &&
    typeof row.mapped === 'boolean' && typeof row.participantRef === 'string' && !!row.participantRef &&
    (!query.participantRef || query.participantRef === row.participantRef) && typeof row.at === 'string' &&
    row.at.endsWith('Z') && Date.parse(row.at) >= Date.parse(query.from) && Date.parse(row.at) < Date.parse(query.to)
}

export function peerClient(request: Request) {
  return {
    async discover() { return peerCatalog(await request(base + 'solutions')) },
    async records(peer: Peer, query: Query, signal: AbortSignal) {
      const release = releases[peer]
      const data = await request(`${base}solutions/${release.id}/records`, 'POST', query, signal) as
        { workspace: string; action: string; rows: PeerRecord[] } | null
      if (data?.workspace !== 'W1' || data.action !== release.action || !Array.isArray(data.rows) ||
          !data.rows.every(row => validRecord(row, query))) throw Error('Records unavailable')
      return data.rows
    },
    async open(target: Peer, revision: number, row: PeerRecord, query: Query, signal: AbortSignal): Promise<Launch> {
      if (!row.mapped || !validRecord(row, query)) throw Error('Related records unavailable')
      const { from, to } = query
      const intent = { sourceRef: row.ref, targetAction: releases[target].action, participantRef: row.participantRef, from, to }
      const link = await request(base + 'links', 'POST', intent, signal) as { linkId?: string } | null
      if (typeof link?.linkId !== 'string' || !/^[\w-]{1,256}$/.test(link.linkId)) throw Error('Related records unavailable')
      const resolved = await request(`${base}links/${link.linkId}/resolve`, 'POST', {}, signal) as Partial<typeof intent> | null
      if (resolved?.targetAction !== intent.targetAction || resolved.participantRef !== intent.participantRef ||
          resolved.from !== from || resolved.to !== to) throw Error('Related records unavailable')
      return { target, revision, participantRef: resolved.participantRef, from, to }
    },
  }
}
