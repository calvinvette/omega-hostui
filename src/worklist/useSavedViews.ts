import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useSession } from '../registry/Session'
import { initial, readView, sharedId, type SavedView, type View } from './ViewState'

export function useSavedViews(saved: View[], setSaved: Dispatch<SetStateAction<View[]>>) {
  const { connection } = useSession()
  const client = connection?.client
  const [view, setView] = useState(initial)
  const [message, setMessage] = useState('')
  const [remote, setRemote] = useState<SavedView[]>([])
  const [shared, setShared] = useState<SavedView>()
  const [linkId, setLinkId] = useState(sharedId)
  const [pending, setPending] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const current = remote.find(item => item.view.name === view.name.trim())
  const choices = client ? remote.map(item => item.view) : saved
  const writable = !connection || connection.snapshot.permissions.includes('views.write')
  const shareable = !!connection?.snapshot.permissions.includes('views.share')

  useEffect(() => {
    let disposed = false
    if (client) client.listViews().then(value => {
      if (!Array.isArray(value)) throw Error('Invalid list')
      if (!disposed) setRemote(value.map(readView))
    }).catch(() => { if (!disposed) setMessage('Saved views unavailable.') })
    return () => { disposed = true }
  }, [client])

  useEffect(() => {
    if (!linkId || !client) return
    let disposed = false
    let timer: number
    let previous = -1
    async function refresh() {
      try {
        const item = readView(await client!.openView(linkId!))
        if (disposed) return
        if (item.version !== previous) setView(item.view)
        previous = item.version
        setShared(item)
        timer = window.setTimeout(refresh, 3000)
      } catch {
        if (disposed) return
        setView(initial)
        setShared(undefined)
        setUnavailable(true)
      }
    }
    void refresh()
    return () => { disposed = true; window.clearTimeout(timer) }
  }, [client, linkId])

  function closeLink() {
    history.replaceState(null, '', location.pathname + location.search)
    setLinkId(undefined)
    setShared(undefined)
    setUnavailable(false)
    setView(initial)
  }

  async function update(action: () => Promise<void>) {
    setPending(true)
    try { await action() }
    catch { setMessage('View unavailable or changed. Reopen the worklist to refresh.') }
    finally { setPending(false) }
  }

  function upsert(item: SavedView) {
    setRemote(list => [...list.filter(entry => entry.id !== item.id), item])
  }

  function save(page: number) {
    const name = view.name.trim()
    if (!name || !writable) return
    const next = { ...view, name, page }
    void update(async () => {
      if (client) upsert(readView(await client.saveView({ view: next, id: current?.id, version: current?.version })))
      else setSaved(list => [...list.filter(item => item.name !== name), next])
      setView(next)
      setMessage(client ? `Saved ${name}.` : `Saved ${name} for this session.`)
    })
  }

  function open(name: string) {
    const match = choices.find(item => item.name === name)
    if (!match) return
    void update(async () => {
      if (client) {
        const entry = remote.find(item => item.view.name === name)
        if (!entry) return
        const item = readView(await client.openView(entry.id))
        upsert(item)
        setView(item.view)
      } else setView(match)
      setMessage(`Opened ${name}.`)
    })
  }

  function remove() {
    if (!writable) return
    void update(async () => {
      if (client && current) {
        await client.removeView(current.id, current.version)
        setRemote(list => list.filter(item => item.id !== current.id))
      } else setSaved(list => list.filter(item => item.name !== view.name))
      setMessage(`Deleted ${view.name}.`)
      setView(previous => ({ ...previous, name: '' }))
    })
  }

  function share() {
    if (!client || !current || !shareable) return
    void update(async () => {
      const next = readView(await client.shareView(current.id, current.version, !current.link))
      upsert(next)
      setMessage(next.link ? 'Shared with authorized viewers.' : 'Sharing stopped.')
    })
  }

  return { view, setView, message, choices, pending, writable, shareable, current, linkId, shared,
    unavailable, closeLink, save, open, remove, share }
}
