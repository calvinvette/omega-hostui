import '@angular/compiler'
import { Component, createComponent } from '@angular/core'
import { createApplication } from '@angular/platform-browser'
import { angularAdapter, type ComponentPackage, type LinkedState } from '@omega/hostui-components'

class SelectionSummary {
  linkedState!: LinkedState
}
Component({
  selector: 'omega-selection-summary', standalone: true, inputs: ['linkedState'],
  template: '<strong>{{ linkedState.selection.length }} selected</strong> · {{ linkedState.workspace }}',
})(SelectionSummary)

export async function angularSample() {
  const app = await createApplication()
  const component: ComponentPackage = {
    id: 'angular-summary', digest: 'bundled-angular-v1', api: 1,
    mount: angularAdapter(hostElement => createComponent(SelectionSummary, {
      hostElement, environmentInjector: app.injector,
    })),
  }
  return { packages: [component], dispose: () => app.destroy() }
}
