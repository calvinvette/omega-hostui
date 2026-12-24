import { useState } from 'react'
import type { Cell, Worksheet } from 'exceljs'

const rowsPerPage = 50
const colsPerPage = 12

function edit(cell: Cell, value: string, kind = typeof cell.value) {
  if (value === cell.text) return
  if (!value) cell.value = null
  else if (kind === 'number' && value.trim() && Number.isFinite(Number(value))) cell.value = Number(value)
  else if (kind === 'boolean' && /^(true|false)$/i.test(value)) cell.value = value.toLowerCase() === 'true'
  else cell.value = value // Text beginning with '=' stays literal. Formulas are never evaluated here.
}

interface PagerProps {
  label: string
  count: number
  first: number
  step: number
  move: (offset: number) => void
}

function Pager({ label, count, first, step, move }: PagerProps) {
  if (count <= step) return null
  return <div className="toolbar">
    <button type="button" disabled={!first} onClick={() => move(first - step)}>Previous {label}</button>
    <span aria-live="polite">{first + 1}–{Math.min(count, first + step)} of {count} {label}</span>
    <button type="button" disabled={first + step >= count} onClick={() => move(first + step)}>Next {label}</button>
  </div>
}

// A worksheet owns its dimensions. ExcelJS creates cells on getCell, so reading
// worksheet.rowCount again on every render would keep adding blank rows.
export function WorkbookGrid({ sheet }: { sheet: Worksheet }) {
  const [rows] = useState(() => Math.min(1048576, Math.max(5, sheet.rowCount)))
  const [cols] = useState(() => Math.min(16384, Math.max(2, sheet.columnCount)))
  const [rowOffset, setRowOffset] = useState(0)
  const [colOffset, setColOffset] = useState(0)
  const visibleRows = Array.from({ length: Math.min(rowsPerPage, rows - rowOffset) }, (_, i) => rowOffset + i + 1)
  const visibleCols = Array.from({ length: Math.min(colsPerPage, cols - colOffset) }, (_, i) => colOffset + i + 1)

  return <>
    <Pager label="columns" count={cols} first={colOffset} step={colsPerPage} move={setColOffset} />
    <div className="table-scroll sheet-grid">
      <table aria-label={sheet.name}>
        <thead><tr><th scope="col">Row</th>{visibleCols.map(col => <th scope="col" key={col}>{sheet.getColumn(col).letter}</th>)}</tr></thead>
        <tbody>{visibleRows.map(row => <tr key={row}>
          <th scope="row">{row}</th>
          {visibleCols.map(col => {
            const cell = sheet.getCell(row, col)
            const kind = typeof cell.value
            const editable = !cell.isMerged && (cell.value === null || ['string', 'number', 'boolean'].includes(kind))
            return <td key={col}><input aria-label={`${sheet.name} ${cell.address}`} defaultValue={cell.text}
              readOnly={!editable} onChange={event => {
                if (editable) edit(cell, event.currentTarget.value, kind)
              }} onBlur={event => { event.currentTarget.value = cell.text }} /></td>
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <Pager label="rows" count={rows} first={rowOffset} step={rowsPerPage} move={setRowOffset} />
  </>
}
