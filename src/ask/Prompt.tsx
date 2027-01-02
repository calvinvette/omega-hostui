import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowUp, AtSign, FileText, LoaderCircle } from 'lucide-react'
import type { Source } from './service'

// No answers, tokens or service settings are stored in the local recall list.
export function useQuestions(scope: string) {
  const key = `omega.ask.questions.${scope}`
  const [items, setItems] = useState<string[]>(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(key) || '[]')
      if (Array.isArray(data)) return data.filter(q => typeof q === 'string' && q.length <= 4000).slice(0, 50)
    } catch { /* A blocked browser store still permits recall in this window. */ }
    return []
  })
  function save(next: string[]) {
    setItems(next)
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
    } catch { /* Memory only. */ }
  }
  return { items, remember: (q: string) => save([q, ...items.filter(item => item !== q)].slice(0, 50)), clear: () => save([]) }
}

interface Props {
  sources: Source[]
  items: string[]
  value: string
  busy: boolean
  update: (value: string) => void
  attach: (source: Source) => void
  submit: () => void
}

export function Prompt({ sources, items, value, busy, update, attach, submit }: Props) {
  const input = useRef<HTMLTextAreaElement>(null)
  const list = useId()
  const [caret, setCaret] = useState(-1)
  const [highlight, setHighlight] = useState(0)
  const recall = useRef({ index: -1, draft: '' })
  const match = caret < 0 ? null : value.slice(0, caret).match(/(?:^|\s)@([^@\n"]*)$/)
  const search = match?.[1].toLowerCase() ?? ''
  const choices = match ? sources.filter(d => d.name.toLowerCase().includes(search)).slice(0, 25) : []
  const active = choices.length ? highlight % choices.length : 0
  const option = (i: number) => `${list}-${i}`
  useEffect(() => {
    if (choices.length) input.current?.ownerDocument.getElementById(`${list}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, list, choices.length])
  useEffect(() => {
    if (!busy) input.current?.focus({ preventScroll: true })
  }, [busy])

  function edit(next: string, position: number) {
    recall.current.index = -1
    update(next)
    setCaret(position)
    setHighlight(0)
  }
  function insert(fragment: string, start: number, end: number, suggest = false) {
    const next = value.slice(0, start) + fragment + value.slice(end)
    if (next.length > 4000) return false
    const at = start + fragment.length
    edit(next, suggest ? at : -1)
    input.current?.ownerDocument.defaultView?.requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(at, at)
    })
    return true
  }
  function choose(doc: Source) {
    if (match && insert(`@"${doc.name}" `, caret - match[1].length - 1, caret)) attach(doc)
  }
  function keydown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || busy) return
    const area = event.currentTarget
    const key = event.key
    const direction = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0
    if (match && key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setCaret(-1)
    } else if (choices.length && (key === 'Enter' || key === 'Tab' || direction)) {
      event.preventDefault()
      if (direction) setHighlight((active - direction + choices.length) % choices.length)
      else choose(choices[active])
    } else if (key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (value.trim()) {
        recall.current.index = -1
        setCaret(-1)
        submit()
      }
    } else if (direction && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey &&
        area.selectionStart === area.selectionEnd && items.length) {
      // Preserve ordinary vertical movement inside a multiline draft.
      if (direction > 0 ? value.slice(0, area.selectionStart).includes('\n') : value.slice(area.selectionEnd).includes('\n')) return
      const state = recall.current
      if (state.index < 0 && direction < 0) return
      event.preventDefault()
      if (state.index < 0) state.draft = value
      state.index = Math.max(-1, Math.min(items.length - 1, state.index + direction))
      update(items[state.index] ?? state.draft)
      setCaret(-1)
    }
  }
  return <form className="ask-compose" onSubmit={event => {
    event.preventDefault()
    if (value.trim() && !busy) { recall.current.index = -1; setCaret(-1); submit() }
  }}>
    {match && <div className="ask-matches" id={list} role="listbox" aria-label="Document suggestions">
      {choices.map((doc, i) => <button key={doc.id} role="option" id={option(i)} aria-selected={active === i} type="button"
        tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => choose(doc)}>
        <FileText size={16} aria-hidden />{doc.name}</button>)}
      {!choices.length && <span role="status">No matching documents</span>}
    </div>}
    <textarea ref={input} aria-label="Question" placeholder="Ask about your documents…" rows={2} maxLength={4000}
      value={value} readOnly={busy} aria-autocomplete="list" aria-controls={match ? list : undefined}
      aria-activedescendant={choices.length ? option(active) : undefined}
      onChange={e => edit(e.target.value, e.target.selectionStart)} onKeyDown={keydown}
      onSelect={e => { if (caret >= 0) setCaret(e.currentTarget.selectionStart) }}
      onClick={e => setCaret(e.currentTarget.selectionStart)} onBlur={() => setCaret(-1)} />
    <div className="ask-compose-tools">
      <button type="button" className="ask-mention" aria-label="Mention a document" disabled={busy} onClick={() => {
        const area = input.current!
        const pos = area.selectionStart
        insert(pos && !/\s/.test(value[pos - 1]) ? ' @' : '@', pos, area.selectionEnd, true)
      }}><AtSign size={16} aria-hidden /> Document</button>
      <span className="ask-hint">{value.length > 3800 ? `${value.length} / 4000` : '↑ Previous · Shift + Enter for a new line'}</span>
      <button className="ask-send" type="submit" aria-label="Send question" disabled={busy || !value.trim()}>
        {busy ? <LoaderCircle aria-hidden className="ask-spin" size={18} /> : <ArrowUp size={18} aria-hidden />}
      </button>
    </div>
  </form>
}
