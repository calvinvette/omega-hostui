import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import type { Workbook } from 'exceljs'
import { WorkbookGrid } from '@omega/hostui-components/WorkbookGrid'

const maxFileSize = 10 * 1024 * 1024

export function Spreadsheet() {
  const [book, setBook] = useState<Workbook>()
  const [index, setIndex] = useState(0)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const active = useRef(true)
  const sheets = book?.worksheets.filter(item => item.state === 'visible') ?? []
  const sheet = sheets[index]

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  async function load(file?: File) {
    if (file && (!/\.xlsx$/i.test(file.name) || file.size > maxFileSize)) {
      setMessage('Choose an XLSX file of 10 MB or less.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const { default: Excel } = await import('exceljs')
      const next = new Excel.Workbook()
      if (file) await next.xlsx.load(await file.arrayBuffer())
      else next.addWorksheet('Review').addRows([['Document', 'Status'], ['Registry extract', 'Complete'], ['Supplemental filing', 'Complete']])
      if (!next.worksheets.some(item => item.state === 'visible')) throw Error('Empty workbook')
      if (!active.current) return
      setBook(next)
      setVersion(value => value + 1)
      setIndex(0)
    } catch {
      if (active.current) setMessage('Could not open this workbook. Choose an unencrypted XLSX file with a visible worksheet.')
    } finally { if (active.current) setBusy(false) }
  }

  async function download() {
    if (!book) return
    setBusy(true)
    setMessage('')
    try {
      book.calcProperties.fullCalcOnLoad = true
      const bytes = await book.xlsx.writeBuffer()
      if (!active.current) return
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'omega-workbook.xlsx'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { if (active.current) setMessage('Could not export this workbook.') }
    finally { if (active.current) setBusy(false) }
  }

  return <section className="card">
    <div className="card-head"><h2>XLSX workbook</h2>
      <button disabled={busy || !sheet} onClick={() => void download()}>Download XLSX</button>
    </div>
    <div className="toolbar">
      <label>Open XLSX <input type="file" accept=".xlsx" disabled={busy} onChange={event => {
        const file = event.target.files?.[0]
        if (file) void load(file)
        event.target.value = ''
      }} /></label>
      <button disabled={busy} onClick={() => void load()}>Open sample</button>
      {sheet && <select aria-label="Worksheet" disabled={busy} value={index} onChange={event => setIndex(Number(event.target.value))}>
        {sheets.map((item, option) => <option key={item.name} value={option}>{item.name}</option>)}
      </select>}
    </div>
    {message && <p role="alert" className="empty">{message}</p>}
    {busy && <p role="status" className="empty">Preparing workbook…</p>}
    {sheet && <div hidden={busy}>
      <WorkbookGrid key={`${version}:${index}`} sheet={sheet} />
      <p className="empty">Edits stay in this view until you download a copy. Formulas and merged cells are read-only.</p>
    </div>}
  </section>
}

export function Presentation() {
  const [link, setLink] = useState('')
  const [embed, setEmbed] = useState('')
  const [error, setError] = useState(false)
  const native = Capacitor.isNativePlatform()
  function open() {
    const published = /^https:\/\/docs\.google\.com\/presentation\/d\/e\/([\w-]+)(?:\/(?:pub|embed))?(?:[?#].*)?$/.exec(link.trim())
    setError(!published)
    setEmbed(published ? `https://docs.google.com/presentation/d/e/${published[1]}/embed` : '')
  }
  return <section className="card">
    <div className="card-head"><h2>Google Slides</h2>
      {embed && <button onClick={() => { setEmbed(''); setLink('') }}>Close presentation</button>}
    </div>
    <form className="toolbar" onSubmit={event => { event.preventDefault(); open() }}>
      <input type="url" aria-label="Published Google Slides link" placeholder="Published Google Slides link"
        value={link} onChange={event => { setLink(event.target.value); setError(false) }} required />
      <button type="submit">Open presentation</button>
    </form>
    {error && <p role="alert" className="empty">Enter a published Google Slides URL.</p>}
    {embed && <div className="detail">
      {native && <p>Open this presentation outside the app to keep the native bridge isolated.</p>}
      <a href={embed} target="_blank" rel="noopener noreferrer">View in browser</a>
    </div>}
    {embed && !native && <iframe className="slides" title="Google Slides presentation" src={embed}
      sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" allowFullScreen />}
  </section>
}
