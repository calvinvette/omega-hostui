// A popup is another view of the same session, never another login or a token-bearing URL.
let active: Document | undefined
export const askVisibility = new EventTarget()
export function askVisible() {
  return Boolean(active?.defaultView && !active.defaultView.closed && !active.hidden)
}

export function openWindow(onReturn: () => void) {
  const popup = window.open('', '_blank', 'popup,width=560,height=740,resizable=yes,scrollbars=yes')
  if (!popup) return
  const doc = popup.document
  popup.opener = null
  doc.title = 'AskΩ · Omega'
  doc.documentElement.lang = document.documentElement.lang || 'en'
  const theme = () => { doc.documentElement.dataset.theme = document.documentElement.dataset.theme || 'system' }
  theme()
  const observer = new MutationObserver(theme)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  for (const style of document.querySelectorAll('style,link[rel="stylesheet"]')) {
    if (style instanceof HTMLLinkElement && new URL(style.href).origin !== location.origin) continue
    doc.head.append(style.cloneNode(true))
  }
  const mount = doc.createElement('div')
  doc.body.append(mount)
  active = doc
  const check = () => askVisibility.dispatchEvent(new Event('change'))
  const poll = setInterval(() => { if (popup.closed) returned() }, 500)
  function dispose() {
    clearInterval(poll)
    observer.disconnect()
    doc.removeEventListener('visibilitychange', check)
    window.removeEventListener('pagehide', close)
    if (active === doc) active = undefined
  }
  function returned() {
    if (active !== doc) return
    dispose()
    onReturn()
    check()
  }
  function close() {
    dispose()
    if (popup && !popup.closed) popup.close()
  }
  doc.addEventListener('visibilitychange', check)
  popup.addEventListener('pagehide', returned, { once: true })
  window.addEventListener('pagehide', close, { once: true })
  return { mount, close, focus: () => popup.focus() }
}
