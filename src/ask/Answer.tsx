import { createElement, Fragment, memo, useId, useRef, type ReactNode } from 'react'
import { marked, type Token, type Tokens } from 'marked'
import type { Citation, Turn } from './service'

// Render a whitelist of Markdown tokens. HTML and image URLs never reach the DOM as markup.
function markdown(source: string, note: (value: string) => ReactNode) {
  function render(tokens: Token[], depth = 0): ReactNode {
    if (depth > 32) return tokens.map(t => t.raw).join('')
    const children = (items: Token[]) => render(items, depth + 1)
    return tokens.map((t, index) => {
      const body = () => children('tokens' in t ? t.tokens ?? [] : [])
      switch (t.type) {
        case 'space': case 'def': return null
        case 'paragraph': return <p key={index}>{body()}</p>
        case 'heading': return createElement(`h${Math.min(6, t.depth + 2)}`, { key: index }, body())
        case 'strong': return <strong key={index}>{body()}</strong>
        case 'em': return <em key={index}>{body()}</em>
        case 'del': return <del key={index}>{body()}</del>
        case 'br': return <br key={index} />
        case 'hr': return <hr key={index} />
        case 'code': return <pre key={index}><code>{t.text}</code></pre>
        case 'codespan': return <code key={index}>{t.text}</code>
        case 'blockquote': return <blockquote key={index}>{body()}</blockquote>
        case 'list': {
          const items = t.items.map((item: Tokens.ListItem, k: number) => <li key={k}>{children(item.tokens)}</li>)
          return t.ordered ? <ol key={index} start={Number(t.start)}>{items}</ol> : <ul key={index}>{items}</ul>
        }
        case 'table': return <div key={index} className="ask-table"><table>
          <thead><tr>{t.header.map((h: Tokens.TableCell, i: number) => <th key={i}>{children(h.tokens)}</th>)}</tr></thead>
          <tbody>{t.rows.map((row: Tokens.TableCell[], i: number) => <tr key={i}>{row.map((cell, j) =>
            <td key={j}>{children(cell.tokens)}</td>)}</tr>)}</tbody>
        </table></div>
        case 'link': {
          if (/^\[\^[\w-]+\]$/.test(t.raw)) return <Fragment key={index}>{note(t.raw)}</Fragment>
          const url = URL.canParse(t.href) ? new URL(t.href) : undefined
          if (url?.protocol === 'https:' && !url.username && !url.password) {
            return <a key={index} href={url.href} target="_blank" rel="noopener noreferrer">{t.text}</a>
          }
          return t.text
        }
        case 'image': case 'escape': return t.text
        case 'text': return <Fragment key={index}>{t.tokens ? body() : note(t.text)}</Fragment>
        default: return t.raw
      }
    })
  }
  try { return render(marked.lexer(source, { gfm: true })) } catch { return <pre>{source}</pre> }
}

export const Answer = memo(function Answer({ turn }: { turn: Turn }) {
  const notes = useRef<(HTMLDetailsElement | null)[]>([])
  const base = useId()
  function cite(value: string) {
    return value.split(/(\[\^[\w-]{1,64}\])/g).map((part, i) => {
      if (i % 2 === 0) return part
      const index = turn.citations.findIndex(c => c.id === part.slice(2, -1))
      if (index < 0) return part
      return <sup key={i}><button className="ask-note" type="button" aria-label={`Citation ${index + 1}`}
        aria-controls={`${base}-${index}`} onClick={() => {
          const item = notes.current[index]
          if (!item) return
          item.open = true
          item.querySelector('summary')?.focus({ preventScroll: true })
          item.scrollIntoView({ block: 'nearest' })
        }}>{index + 1}</button></sup>
    })
  }
  return <div className="ask-answer">
    {markdown(turn.answer, cite)}
    {turn.citations.length > 0 && <div className="ask-citations" role="group" aria-label="Sources">
      {turn.citations.map((c: Citation, i) => <details key={c.id} id={`${base}-${i}`} ref={el => { notes.current[i] = el }}>
        <summary><span>{i + 1}</span> {c.name}{c.locator && <> · {c.locator}</>}</summary>
        {c.quote ? <blockquote>{c.quote}</blockquote> : <p>Document {c.documentId}</p>}
      </details>)}
    </div>}
  </div>
})
