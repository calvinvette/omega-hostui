# HostUI components

`@omega/hostui-components` is an internal npm workspace. The shell builds its TypeScript sources and supplies the React runtime, theme tokens and layout rules. Run `npm run typecheck --workspace @omega/hostui-components` from the repository root. `npm test` covers grants, cleanup, linked state, motion and scale. `npm run test:e2e` exercises the browser bindings.

| Import | Purpose |
| --- | --- |
| `@omega/hostui-components` | Framework-neutral `ComponentPackage`, `Catalog`, `ViewSlot`, `LinkedState` and `angularAdapter` |
| `@omega/hostui-components/Panel` | React `ComponentPanel` and `PanelBoundary` for independent view slots |
| `@omega/hostui-components/Scene` | Three.js scene with camera controls, points, relationships, walls and selection |
| `@omega/hostui-components/GoogleMap` | Opt-in web map with observed and estimated locations |
| `@omega/hostui-components/CoordinatePlot` | Local coordinate display with metre scale, selectable markers and uncertainty areas |
| `@omega/hostui-components/motion` | Per-participant segments and interpolation between nearby timestamps |
| `@omega/hostui-components/WorkbookGrid` | Paged editing for an ExcelJS worksheet |

## Contributing a component

Use an operator-reviewed implementation and a matching catalog entry. For example, this framework-neutral view accepts only the current authorized selection.

```ts
import type { ComponentPackage, LinkedState } from '@omega/hostui-components'

export function selectionCount(digest: string): ComponentPackage {
  return {
    id: 'selection-count', api: 1, digest,
    mount(element, initial) {
      const output = document.createElement('output')
      const update = (state: LinkedState) => {
        output.textContent = `${state.selection.length} selected`
      }
      element.append(output)
      update(initial)
      return { update, dispose: () => output.remove() }
    },
  }
}
```

1. Include the reviewed implementation in the application build. Pin the expected ID, API major and digest in the host. The registry supplies grants and availability. A registry response cannot supply executable JavaScript or an import URL.
2. Pass a complete workspace catalog and authorized state into `ComponentPanel` or `ViewSlot.show`. The host owns each mount element. Within one workspace, revisions advance monotonically. Duplicate IDs and conflicting grants fail closed.
3. Release event handlers, subscriptions, in-flight requests, framework roots, renderers and browser objects on `dispose`. A failed mount must clean up anything it created before throwing. Give components only the action callbacks they need. Keep credentials and the Capacitor bridge in the host.
4. Test repeated updates, revocation, a stale snapshot, a failed mount and changing workspace. See [the lifecycle tests](../../tests/lifecycle.test.ts) and [the React and Angular adapters](../../src/adapters/contract.ts).

The package boundary organizes trusted code. Components in the same JavaScript realm have the privileges of the application. Never import unreviewed code into a web or native build.
