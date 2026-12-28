import type { Dispatch, SetStateAction } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { dateTime, type RecordEntry } from '../workspace'
import { useSavedViews } from '../worklist/useSavedViews'
import { cycleSort, fields, kinds, pageSizes, recordsForView, type Field, type View } from '../worklist/ViewState'
export type { View } from '../worklist/ViewState'

function Columns({ view, update }: { view: View; update: (next: View) => void }) {
  const hidden = (Object.keys(fields) as Field[]).filter(field => !view.columns.includes(field))
  function move(index: number, offset: number) {
    const columns = [...view.columns]
    columns.splice(index + offset, 0, ...columns.splice(index, 1))
    update({ ...view, columns })
  }
  return <details className="dropdown"><summary>Columns</summary><div style={{ width: 'max-content' }}>
    {[...view.columns, ...hidden].map((field, index) => {
      const visible = view.columns.includes(field)
      return <span className="controls" key={field}>
        <label><input type="checkbox" checked={visible} disabled={view.columns.length === 1 && visible}
          onChange={() => update({ ...view, columns: visible ? view.columns.filter(item => item !== field) : [...view.columns, field] })} />{fields[field]}</label>
        {visible && <>
          <button aria-label={`Move ${fields[field]} left`} disabled={index === 0} onClick={() => move(index, -1)}><ChevronLeft size={14} /></button>
          <button aria-label={`Move ${fields[field]} right`} disabled={index === view.columns.length - 1} onClick={() => move(index, 1)}><ChevronRight size={14} /></button>
        </>}
      </span>
    })}
  </div></details>
}

export function Worklist({ rows, selected, toggle, saved, setSaved }: {
  rows: RecordEntry[]; selected: string[]; toggle: (id: string) => void; saved: View[]; setSaved: Dispatch<SetStateAction<View[]>>
}) {
  const state = useSavedViews(saved, setSaved)
  const { view, setView, message, choices, pending, linkId, shared, closeLink, current } = state
  if (linkId && !shared) return <section className="card notice">
    <p role="status">{state.unavailable ? 'Shared view unavailable.' : 'Verifying shared view…'}</p>
    <button onClick={closeLink}>Close shared view</button>
  </section>
  const { page, lastPage, items, count } = recordsForView(rows, view, shared?.references)
  return <section className="card">
    <div className="card-head"><h2>{shared ? shared.view.name : 'Records'}</h2><span className="muted">{count} records</span></div>
    <div className="toolbar">
      <input type="search" aria-label="Filter records" maxLength={500} placeholder="Search records…" value={view.query} onChange={event => setView({ ...view, query: event.target.value, page: 0 })} />
      <select aria-label="Record type" value={view.kind} onChange={event => setView({ ...view, kind: event.target.value, page: 0 })}>
        <option value="">All types</option>{kinds.map(kind => <option key={kind}>{kind}</option>)}
      </select>
      <Columns view={view} update={setView} />
      {!!view.sorts.length && <button onClick={() => setView({ ...view, sorts: [], page: 0 })}>Clear sorting</button>}
    </div>
    <div className="table-scroll"><table><thead><tr><th scope="col">Select</th>{view.columns.map(field => {
      const priority = view.sorts.findIndex(item => item.field === field)
      const Direction = view.sorts[priority]?.desc ? ArrowDown : ArrowUp
      return <th scope="col" key={field}><button className="text-button sort" onClick={() => setView(cycleSort(view, field))}>
        {fields[field]}{priority >= 0 && <><Direction size={14} aria-label={view.sorts[priority].desc ? 'descending' : 'ascending'} /><span>{priority + 1}</span></>}
      </button></th>
    })}</tr></thead><tbody>{items.map(row => <tr key={row.id}>
      <td><input type="checkbox" aria-label={`Select ${row.title}`} checked={selected.includes(row.id)} onChange={() => toggle(row.id)} /></td>
      {view.columns.map(field => <td key={field}>{field === 'at' ? dateTime(row.at) : row[field]}</td>)}
    </tr>)}</tbody></table></div>
    {!count && <p className="empty">No records match these filters.</p>}
    <div className="toolbar pagination">
      <label>Rows <select value={view.size} onChange={event => setView({ ...view, size: Number(event.target.value), page: 0 })}>
        {pageSizes.map(size => <option key={size}>{size}</option>)}
      </select></label>
      <span>Page {page + 1} of {lastPage + 1}</span>
      <button aria-label="Previous page" disabled={page === 0} onClick={() => setView({ ...view, page: page - 1 })}><ChevronLeft size={17} /></button>
      <button aria-label="Next page" disabled={page === lastPage} onClick={() => setView({ ...view, page: page + 1 })}><ChevronRight size={17} /></button>
    </div>
    {shared ? <div className="toolbar"><button onClick={closeLink}>Close shared view</button></div> : state.writable && <div className="toolbar saved">
      <input aria-label="View name" placeholder="View name" maxLength={100} disabled={pending} value={view.name} onChange={event => setView({ ...view, name: event.target.value })} />
      <button disabled={pending || !view.name.trim()} onClick={() => state.save(page)}>Save view</button>
      <select aria-label="Saved views" disabled={pending} value="" onChange={event => state.open(event.target.value)}>
        <option value="">Open saved view…</option>{choices.map(item => <option key={item.name}>{item.name}</option>)}
      </select>
      <button disabled={pending || !choices.some(item => item.name === view.name)} onClick={state.remove}>Delete view</button>
      {state.shareable && current && <button disabled={pending} onClick={state.share}>{current.link ? 'Stop sharing' : 'Share view'}</button>}
      {current?.link && <input readOnly aria-label="Shared view link" value={`${location.origin}${location.pathname}#view=${current.link}`} onFocus={event => event.target.select()} />}
      <span role="status" className="muted">{message}</span>
    </div>}
  </section>
}
