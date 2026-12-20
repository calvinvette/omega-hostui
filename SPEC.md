---
id: SPEC-omega-hostui
companions: []
sources: []
---

# Omega HostUI specification

## Why

An analyst needs one place to see which records are available, why work is incomplete and what evidence supports a finding. The shell coordinates views, input and accessibility. Each solution remains independently releasable.

## Capabilities

| ID | Intent | Success |
|---|---|---|
| UI-1 | Discover and load compatible, approved solutions. | An authorized navigation entry appears once per available solution. A missing, revoked or incompatible remote leaves the shell and other views usable. A stale manifest never loads replacement code. |
| UI-2 | Inspect progress and errors without needing an Airflow account. | The pipeline visualizer drills from searches into distinct documents, downloads, processing, completion and prior attempts. Three searches returning two documents yield two documents. One partial search stays visible after a successful retry. A permitted user can open the failed task or the filtered error worklist. |
| UI-3 | Create and share a repeatable worklist. | Multi-column sort direction, filters, pagination, page size and visible column order round-trip through save, edit and reopen. Deleting a view invalidates its link. Sharing a query never grants access to its underlying results. |
| UI-4 | Explore the same authorized selection across multiple views. | Select records or people on a graph, open their list, compare calendar and timeline side by side and scrub once. Linked panels move together without update loops. An unlinked panel keeps its own range. |
| UI-5 | Review time, geography and reconstructions without losing source context. | Calendar supports 1, 3 and 12 months and month/year navigation. Horizontal and vertical timelines interleave or separate datasets and expose summary detail. Google Maps, participant playback and floorplan reconstruction share timestamps and distinguish observations from interpolation. |
| UI-6 | Use the same workflows on web, phone and tablet. | Keyboard, mouse and touch can open, filter, follow and dismiss a linked view. System theme and user override persist. Mobile resume reauthorizes before showing cached content. Reduced motion and a non-animated view remain usable. |

## Constraints

Use TypeScript, Node.js 26, React, a first-class Angular adapter and Capacitor on iOS and Android. Community adapters use the same versioned mount, update and cleanup lifecycle. Restrict code to operator-approved registry packages. Separate the native bridge from dynamically loaded content. WebMCP and proxies enforce the same workspace policy as interactive controls.

The [v1 contracts](https://github.com/calvinvette/omega-platform/blob/main/docs/specs/spec-omega-platform/contracts.md) are the proposed data boundary. The durable run projection drives the visualizer. Airflow is an optional authorized operations drill-down. Display unknown and stale states explicitly. Never infer completion from a trace or a green task.

## Non-goals

No direct Kafka or database access from the browser, forced peer installation, unrestricted native API access or separate pipeline visualizer repository for the first release.

## Success signal

Complete the parent scenario in a desktop browser, then reopen the same worklist on a phone and tablet. After a role change, the previous workspace's results, error details and action links disappear from active and restored views.

## Open details

Confirm offline evidence policy, spreadsheet service requirements and approved 3D export formats. Treat unsupported mobile plug-ins as unavailable and retain a supported web fallback.
