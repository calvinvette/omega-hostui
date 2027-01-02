import { useState } from 'react'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import { corners, type Agent, type Catalog, type Corner, type Settings } from './service'

type Scope = 'user' | 'session'
interface Props {
  agent: Agent
  catalog: Catalog
  session?: Partial<Settings>
  busy: boolean
  moved: boolean
  hasHistory: boolean
  clearHistory: () => void
  save: (scope: Scope, options: Partial<Settings>, corner?: Corner) => void
  close: () => void
}

export function Preferences({ agent, catalog, session, busy, moved, hasHistory, clearHistory, save, close }: Props) {
  const [scope, setScope] = useState<Scope>(session ? 'session' : 'user')
  const [options, setOptions] = useState<Settings>({ ...agent.settings, ...session })
  const [corner, setCorner] = useState(catalog.corner)
  const [reset, setReset] = useState(false)
  const can = (key: keyof Settings) => agent.fields.includes(key)
  function toggle(key: 'documents' | 'servers', id: string) {
    const current = options[key]
    setOptions({ ...options, [key]: current.includes(id) ? current.filter(k => k !== id) : [...current, id] })
  }
  return <form className="ask-settings" onSubmit={e => {
    e.preventDefault()
    const allowed = Object.fromEntries(agent.fields.map(field => [field, options[field]]))
    save(scope, allowed, reset || corner !== catalog.corner ? corner : undefined)
  }}>
    <div className="ask-scroll">
      <button className="ask-back" type="button" onClick={close}><ArrowLeft size={16} /> Back to chat</button>
      <h3>AskΩ settings</h3>
      <label className="ask-field">Default corner
        <select value={corner} onChange={e => setCorner(e.target.value as Corner)}>
          {corners.map(c => <option value={c} key={c}>{c.startsWith('top') ? 'Top' : 'Bottom'} {c.split('-')[1]}</option>)}
        </select>
      </label>
      {moved && <button type="button" className="ask-back" onClick={() => setReset(true)} disabled={reset}>
        <RotateCcw size={15} />{reset ? 'Placement will reset on save' : 'Return launcher to default corner'}
      </button>}
      <p>Corner preference follows your account. Dragging moves the button on this device.</p>
      {agent.fields.length > 0 && <>
        <h4>{agent.name}</h4>
        <label className="ask-field">Apply to
          <select value={scope} onChange={e => {
            const next = e.target.value as Scope
            setScope(next)
            setOptions({ ...agent.settings, ...(next === 'session' ? session : {}) })
          }}>
            <option value="user">My account</option><option value="session">This session only</option>
          </select>
        </label>
        {scope === 'session' ? <p>These overrides end on disconnect. Saved settings stay unchanged.</p>
          : <p>Save as your defaults for this agent and replace any session overrides.</p>}
        {can('addendum') && <label className="ask-field">Prompt addendum
          <textarea value={options.addendum} maxLength={2000} rows={3} placeholder="Additional instructions for this agent"
            onChange={e => setOptions({ ...options, addendum: e.target.value })} />
        </label>}
        {can('documents') && <fieldset><legend>Pinned documents</legend>
          <p>Included alongside the worklist selection. The agent’s required sources stay pinned.</p>
          {catalog.documents.map(d => {
            const required = agent.defaultDocuments.includes(d.id)
            return <label key={d.id}><input type="checkbox" aria-label={`Pin ${d.name}`} disabled={required}
              checked={required || options.documents.includes(d.id)} onChange={() => toggle('documents', d.id)} />
              {d.name}{required ? ' · Required' : ''}</label>
          })}
        </fieldset>}
        {can('servers') && <fieldset><legend>MCP servers</legend>
          <p>Enabled tools may receive information from the conversation.</p>
          {agent.servers.map(s => <label key={s.id}><input type="checkbox" checked={options.servers.includes(s.id)}
            onChange={() => toggle('servers', s.id)} />{s.name}</label>)}
        </fieldset>}
      </>}
      <h4>On this device</h4>
      <p>Recall the last 50 questions with ↑ and ↓. Clearing this list leaves your saved chats intact.</p>
      <button type="button" disabled={!hasHistory} onClick={clearHistory}>Clear recent questions</button>
    </div>
    <div className="ask-actions"><button type="button" onClick={close} disabled={busy}>Cancel</button>
      <button type="submit" className="ask-primary" disabled={busy}>Save settings</button></div>
  </form>
}
