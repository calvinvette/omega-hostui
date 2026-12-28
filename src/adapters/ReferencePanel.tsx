import { useEffect, useMemo, useState } from 'react'
import './reference.css'
import { ComponentPanel } from '@omega/hostui-components/Panel'
import { reactAdapter, type ComponentPackage } from './contract'
import { hasPeer, releases, type Launch, type Peer, type PeerCatalog, type PeerRecord, type Query } from '../registry/peers'
import type { StackClient } from '../registry/client'

interface Props {
  peer: Peer
  catalog: PeerCatalog
  api: StackClient['peers']
  launch?: Launch
  open: (intent: Launch) => void
}

const initial: Query = { from: '2026-12-15T00:00:00.000Z', to: '2026-12-16T00:00:00.000Z' }

function PeerView({ peer, api, launch, open, catalog, signal }: Props & { signal: AbortSignal }) {
  const target = peer === 'court' ? 'messages' : 'court'
  const [query, setQuery] = useState<Query>(() => launch
    ? { participantRef: launch.participantRef, from: launch.from, to: launch.to } : initial)
  const [rows, setRows] = useState<PeerRecord[]>()
  const [message, setMessage] = useState('')
  const [opening, setOpening] = useState(false)
  const valid = Date.parse(query.from) < Date.parse(query.to)

  useEffect(() => {
    if (!valid) return
    const request = new AbortController()
    const cancel = AbortSignal.any([signal, request.signal])
    api.records(peer, query, cancel).then(data => {
      if (!cancel.aborted) setRows(data)
    }, () => { if (!cancel.aborted) setMessage('Records unavailable.') })
    return () => request.abort()
  }, [api, peer, query, signal, valid])

  function edit(partial: Partial<Query>) {
    setRows(undefined)
    setMessage('')
    setQuery(current => ({ ...current, ...partial }))
  }

  async function follow(row: PeerRecord) {
    setOpening(true)
    setMessage('')
    try {
      const result = await api.open(target, catalog.revision, row, query, signal)
      if (!signal.aborted) open(result)
    } catch {
      if (!signal.aborted) setMessage('Related records unavailable.')
    } finally {
      if (!signal.aborted) setOpening(false)
    }
  }

  return <section className="card reference-view">
    <div className="card-head"><h2>{peer === 'court' ? 'Cases' : 'Participant timeline'}</h2><span>W1 · Fictional records</span></div>
    <fieldset disabled={opening}>
      <legend>Filter records</legend>
      <label>Verified participant <select value={query.participantRef ?? ''}
        onChange={event => edit({ participantRef: event.target.value || undefined })}>
        <option value="">All participants</option>
        <option value="P01">Alex Chen · P01</option>
        {peer === 'messages' && <option value="P99">Alex Chen · P99</option>}
      </select></label>
      {(['from', 'to'] as const).map(key => <label key={key}>{key === 'from' ? 'From (UTC)' : 'Before (UTC)'}
        <input type="date" value={query[key].slice(0, 10)} onChange={event => {
          const day = event.currentTarget.value
          edit({ [key]: day ? `${day}T00:00:00.000Z` : '' })
        }} />
      </label>)}
    </fieldset>
    {!valid ? <p role="alert">Choose a start date before the end date.</p> : message ? <p role="alert">{message}</p>
      : !rows ? <p role="status">Checking access…</p> : !rows.length && <p role="status">No matching records</p>}
    {rows?.map(row => <article key={row.ref}>
      <div><h3>{row.title}</h3><p>{row.name} · {row.participantRef}</p><time dateTime={row.at}>{row.at.slice(0, 16).replace('T', ' ')} UTC</time></div>
      {row.mapped && hasPeer(catalog, target) && <button type="button" disabled={opening} onClick={() => void follow(row)}>
        {target === 'messages' ? 'Open message timeline' : 'Open related cases'}
      </button>}
    </article>)}
  </section>
}

export function ReferencePanel({ peer, api, catalog, launch, open }: Props) {
  const release = releases[peer]
  const packages = useMemo<ComponentPackage[]>(() => [{
    ...release, api: 1,
    mount: reactAdapter(({ signal }) => <PeerView {...{ peer, api, catalog, launch, open, signal }} />),
  }], [api, catalog, launch, open, peer, release])
  const range = { from: Date.parse(initial.from), to: Date.parse(initial.to) }
  return <ComponentPanel id={release.id} packages={packages} catalog={catalog}
    state={{ workspace: catalog.workspace, range, at: range.from, selection: [] }} />
}
