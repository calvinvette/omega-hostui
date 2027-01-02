import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, History as HistoryIcon, Maximize2, Minimize2, PanelBottomOpen, Settings2, SquarePen, X } from 'lucide-react'
import { History, Sources, Transcript } from './Conversation'
import { Launcher, OmegaMark, useLauncher } from './Launcher'
import { Preferences } from './Preferences'
import { Prompt, useQuestions } from './Prompt'
import { openWindow } from './window'
import type { AskService, Catalog, Corner, HistoryPage, Settings, Source, Thread } from './service'
import './ask.css'

interface Props {
  service: AskService
  selected: readonly string[]
  select: (ids: string[]) => void
}

function status(error: unknown) {
  return error instanceof Error && 'status' in error ? error.status : undefined
}

// Mounted only for a server grant. The session key tears down windows and drafts on disconnect.
export default function AskOmega(props: Props) {
  const [initial, setInitial] = useState<Catalog>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    props.service.catalog(controller.signal).then(setInitial).catch(error => {
      if (!controller.signal.aborted && status(error) !== 403) setFailed(true)
    })
    return () => controller.abort()
  }, [props.service, attempt])
  if (failed) return <button className="ask-launch" data-corner="bottom-right" aria-label="Retry loading AskΩ"
    title="Retry loading AskΩ" onClick={() => { setFailed(false); setAttempt(i => i + 1) }}><OmegaMark /></button>
  if (!initial) return null
  return <Workspace {...props} initial={initial} revoked={() => { setInitial(undefined); setAttempt(i => i + 1) }} />
}

function Tool({ name, children, action, disabled }: { name: string; children: ReactNode; action: () => void; disabled?: boolean }) {
  return <button type="button" className="ask-tool" aria-label={name} title={name} disabled={disabled} onClick={action}>{children}</button>
}

function Workspace({ service, selected, select, initial, revoked }: Props & { initial: Catalog; revoked: () => void }) {
  const [catalog, setCatalog] = useState(initial)
  const launcher = useLauncher(catalog.scope)
  const questions = useQuestions(catalog.scope)
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [popup, setPopup] = useState<ReturnType<typeof openWindow>>()
  const [pane, setPane] = useState<'chat' | 'settings' | 'history'>('chat')
  const [thread, setThread] = useState<Thread>()
  const [history, setHistory] = useState<HistoryPage>()
  const [draft, setDraft] = useState('')
  const [extra, setExtra] = useState<string[]>([])
  const [overrides, setOverrides] = useState(new Map<string, Partial<Settings>>())
  const [agentId, setAgent] = useState(initial.agents[0].id)
  const [busy, setBusy] = useState(false)
  const [sending, setSending] = useState<string>()
  const [error, setError] = useState('')
  const dialog = useRef<HTMLElement>(null)
  const agent = catalog.agents.find(a => a.id === agentId) ?? catalog.agents[0]
  const session = overrides.get(agent.id)
  const options = { ...agent.settings, ...session }
  const pins = [...new Set([...agent.defaultDocuments, ...options.documents])]
  const attached = [...selected, ...extra]
  const count = new Set([...pins, ...attached]).size
  useEffect(() => () => popup?.close(), [popup])

  function close() {
    popup?.close()
    setPopup(undefined)
    setOpen(false)
    setExpanded(false)
    setPane('chat')
    requestAnimationFrame(() => launcher.buttonRef.current?.focus())
  }
  function detach() {
    const win = openWindow(() => setPopup(undefined))
    if (win) { setError(''); setPopup(win) }
    else setError('Pop-up blocked. Allow pop-ups for this workspace or expand the dialog here.')
  }
  function dock() {
    window.focus()
    popup?.close()
    setPopup(undefined)
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() } catch (reason) {
      switch (status(reason)) {
        case 401: case 403: revoked(); break
        case 404: setThread(undefined); setError('This conversation is no longer available.'); break
        case 409: setError('This chat has changed. Reopen it from Chat history before sending.'); break
        case 413: setError('The documents are too large together. Select fewer sources.'); break
        case 502: setError('The agent or a selected tool could not answer. Check settings and try again.'); break
        default: setError('AskΩ could not complete the request. Please try again.')
      }
    } finally { setBusy(false); setSending(undefined) }
  }
  function showHistory(more = false) {
    setPane('history')
    if (!more) setHistory(undefined)
    void perform(async () => {
      const list = await service.history(more ? history?.before : null)
      setHistory({ ...list, items: [...(more && history ? history.items : []), ...list.items] })
    })
  }
  function start(id = agent.id, next?: Thread) {
    setError('')
    setPane('chat')
    setThread(next)
    setAgent(id)
    setExtra([])
    setDraft('')
    dialog.current?.querySelector('textarea')?.focus()
  }
  function attach(doc: Source) {
    if (attached.includes(doc.id)) return
    if (doc.worklist) select([...selected, doc.id])
    else if (!pins.includes(doc.id)) setExtra([...extra, doc.id])
  }
  function remove(doc: Source) {
    if (doc.worklist) select(selected.filter(id => id !== doc.id))
    else setExtra(extra.filter(id => id !== doc.id))
  }
  function submit() {
    const question = draft.trim()
    if (!question || busy) return
    setSending(question)
    void perform(async () => {
      const reply = await service.send({ question, selection: selected, attachments: extra, agent: agent.id,
        options: session, thread: thread?.id, revision: thread?.revision })
      questions.remember(question)
      setDraft('')
      setThread(reply)
    })
  }
  function save(scope: 'session' | 'user', changes: Partial<Settings>, corner?: Corner) {
    void perform(async () => {
      let next = catalog
      if (corner) {
        next = await service.save({ corner })
        setCatalog(next)
        launcher.move()
      }
      const map = new Map(overrides)
      if (scope === 'session') map.set(agent.id, changes)
      else if (Object.keys(changes).length) {
        next = await service.save({ agent: agent.id, options: changes })
        setCatalog(next)
        map.delete(agent.id)
      }
      setOverrides(map)
      setPane('chat')
    })
  }
  const panel = <section role="dialog" aria-label="AskΩ" ref={dialog} data-corner={catalog.corner}
    className={`ask-window${expanded || popup ? ' ask-expanded' : ''}`}
    onKeyDown={e => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (pane !== 'chat') setPane('chat')
        else if (expanded && !popup) setExpanded(false)
        else close()
      }
    }}>
    <div className="ask-bar">
      <h2><OmegaMark /><span>AskΩ</span></h2>
      <Tool name="New chat" disabled={busy} action={() => start()}><SquarePen /></Tool>
      <Tool name="Chat history" disabled={busy} action={() => showHistory()}><HistoryIcon /></Tool>
      <Tool name="AskΩ settings" disabled={busy} action={() => { setPane('settings'); setError('') }}><Settings2 /></Tool>
      <span className="ask-divider" />
      {popup ? <Tool name="Dock" action={dock}><PanelBottomOpen /></Tool> : <>
        <Tool name={expanded ? 'Restore' : 'Expand'} action={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </Tool>
        <Tool name="Pop out" action={detach}><ExternalLink /></Tool>
      </>}
      <Tool name="Close AskΩ" action={close}><X /></Tool>
    </div>
    {error && <div className="ask-error" role="alert">{error}</div>}
    {pane === 'history' ? <History list={history} busy={busy} more={() => showHistory(true)} close={() => setPane('chat')}
      open={id => void perform(async () => { const chat = await service.open(id); start(chat.agent, chat) })} />
      : pane === 'settings' ? <Preferences agent={agent} catalog={catalog} session={session} busy={busy}
        moved={Boolean(launcher.point)} hasHistory={Boolean(questions.items.length)} save={save}
        clearHistory={questions.clear} close={() => setPane('chat')} /> : <>
        <div className="ask-agent">
          <select aria-label="Agent" value={agent.id} disabled={busy || Boolean(thread)} onChange={e => setAgent(e.target.value)}>
            {catalog.agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <span title={options.servers.map(s => agent.servers.find(item => item.id === s)?.name).join(', ')}>
            {agent.type === 'reader' ? 'Local excerpts' : agent.type === 'graphrag' ? 'GraphRAG' : 'Agent'}
            {options.servers.length > 0 && ` · ${options.servers.length} MCP`}{session && ' · Session'}
          </span>
        </div>
        <Sources sources={catalog.documents} pins={pins} selected={attached} remove={remove} />
        <Transcript thread={thread} sources={catalog.documents} agent={agent} count={count} busy={busy} pending={sending}
          older={() => void perform(async () => {
            if (!thread?.before) return
            const old = await service.open(thread.id, thread.before)
            setThread({ ...thread, before: old.before, turns: [...old.turns, ...thread.turns] })
          })}
          suggest={q => { setDraft(q); dialog.current?.querySelector('textarea')?.focus() }} />
        <Prompt key={thread?.id ?? agent.id} sources={catalog.documents} items={questions.items} value={draft}
          update={setDraft} busy={busy} attach={attach} submit={submit} />
      </>}
  </section>
  return <>
    {(!open || popup) && <Launcher {...launcher} detached={Boolean(popup)} corner={catalog.corner}
      open={() => popup ? popup.focus() : setOpen(true)} />}
    {open && (popup ? createPortal(panel, popup.mount) : panel)}
  </>
}
