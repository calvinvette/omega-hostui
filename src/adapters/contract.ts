import { createElement, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { PanelBoundary } from '@omega/hostui-components/Panel'
import type { ComponentPackage, LinkedState } from '@omega/hostui-components'

// Public adapter surface. Plain JavaScript implements mount directly. There is no
// credential, registry loader, native bridge or privileged command on LinkedState.
export { angularAdapter } from '@omega/hostui-components'
export type { Catalog, ComponentPackage, LinkedState, MountedView } from '@omega/hostui-components'
export type Mount = ComponentPackage['mount']

export function reactAdapter(View: ComponentType<{ linkedState: LinkedState; signal: AbortSignal }>): Mount {
  return (element, initial) => {
    const target = element.ownerDocument.createElement('div')
    const controller = new AbortController()
    const root = createRoot(target)
    element.replaceChildren(target)
    function update(linkedState: LinkedState) {
      if (controller.signal.aborted) return
      const children = createElement(View, { linkedState, signal: controller.signal })
      root.render(createElement(PanelBoundary, { children }))
    }
    update(initial)
    return {
      update,
      dispose() {
        if (controller.signal.aborted) return
        controller.abort()
        target.remove()
        // The owning React tree may still be committing its own layout effects.
        queueMicrotask(() => root.unmount())
      },
    }
  }
}
