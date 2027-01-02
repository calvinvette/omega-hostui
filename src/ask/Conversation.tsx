import { useLayoutEffect, useRef } from 'react'
import { ArrowLeft, BookOpenText, ChevronRight, FileText, MessageSquare, Pin, X } from 'lucide-react'
import { Answer } from './Answer'
import type { Agent, HistoryPage, Source, Thread } from './service'

export function Sources({ sources, pins, selected, remove }: {
  sources: Source[]; pins: string[]; selected: readonly string[]; remove: (d: Source) => void
}) {
  const docs = sources.filter(d => pins.includes(d.id) || selected.includes(d.id))
  return <div className="ask-sources" role="group" aria-label="Current documents">
    {!docs.length && <span className="ask-no-sources"><FileText size={15} /> No documents selected</span>}
    {docs.map(doc => {
      const pinned = pins.includes(doc.id)
      return <span className="ask-chip" key={doc.id} title={`${doc.name}${pinned ? ' · Pinned' : ''}`}>
        {pinned ? <Pin size={13} aria-label="Pinned" /> : <FileText size={13} aria-hidden />}
        <span>{doc.name}</span>
        {selected.includes(doc.id) && <button type="button" onClick={() => remove(doc)} aria-label={`Remove ${doc.name}`}>
          <X size={13} aria-hidden /></button>}
      </span>
    })}
  </div>
}

export function History({ list, open, close, more, busy }: {
  list?: HistoryPage; open: (id: string) => void; close: () => void; more: () => void; busy: boolean
}) {
  return <div className="ask-scroll ask-history">
    <button className="ask-back" onClick={close}><ArrowLeft size={16} /> Back to chat</button>
    <h3>Chat history</h3>
    {busy && <p role="status">Loading chats…</p>}
    {list && !list.items.length && <p>Start a conversation and it will appear here.</p>}
    {list?.items.map(chat => <button key={chat.id} className="ask-thread" onClick={() => open(chat.id)} disabled={busy}>
      <MessageSquare size={17} aria-hidden />
      <span>{chat.title}<small>{new Date(chat.updated).toLocaleString()} · {chat.revision} {chat.revision === 1 ? 'turn' : 'turns'}</small></span>
      <ChevronRight aria-hidden size={16} />
    </button>)}
    {list?.before && <button onClick={more} disabled={busy}>Older chats</button>}
  </div>
}

interface TranscriptProps {
  thread?: Thread
  agent: Agent
  sources: Source[]
  count: number
  busy: boolean
  pending?: string
  older: () => void
  suggest: (question: string) => void
}
export function Transcript({ thread, agent, sources, count, busy, pending, older, suggest }: TranscriptProps) {
  const log = useRef<HTMLDivElement>(null)
  const anchor = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = log.current
    if (el) el.scrollTop = anchor.current === null ? el.scrollHeight : el.scrollHeight - anchor.current
    anchor.current = null
  }, [thread, pending])
  return <div ref={log} className="ask-log ask-scroll" role="log" aria-label="Conversation" aria-live="polite" tabIndex={0}>
    {!thread && !pending && <div className="ask-welcome">
      <div className="ask-book"><BookOpenText size={23} aria-hidden /></div>
      <h3>{count ? 'What would you like to know?' : 'Start with your documents'}</h3>
      <p>{count ? agent.type === 'reader' ? 'Search selected excerpts and review their sources.'
        : `Ask ${agent.name} about ${count === 1 ? 'this source' : 'these sources'}.`
        : 'Select records in the worklist or type @ to find a file by name.'}</p>
      {count > 0 && <button className="ask-suggest" onClick={() => suggest(agent.type === 'reader'
        ? 'Show the review details with sources.' : 'Summarize the key findings with citations.')}>
        {agent.type === 'reader' ? 'Find review details' : 'Summarize key findings'} <ChevronRight size={15} />
      </button>}
    </div>}
    {thread?.before && <button disabled={busy} onClick={() => {
      const el = log.current!
      anchor.current = el.scrollHeight - el.scrollTop
      older()
    }}>Earlier messages</button>}
    {thread?.turns.map(turn => <article className="ask-turn" key={turn.revision}>
      <div className="ask-question">{turn.question}</div>
      <div className="ask-attribution"><span>{agent.name}</span><time dateTime={new Date(turn.created).toISOString()}>
        {new Date(turn.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </time></div>
      <Answer turn={turn} />
      {turn.documents.length > 0 && <details className="ask-context"><summary>{turn.documents.length} {turn.documents.length === 1 ? 'document' : 'documents'} used</summary>
        <ul>{turn.documents.map(id => <li key={id}>{sources.find(d => d.id === id)?.name || id}</li>)}</ul>
      </details>}
    </article>)}
    {pending && <><div className="ask-question">{pending}</div><p role="status">Waiting for {agent.name}…</p></>}
  </div>
}
