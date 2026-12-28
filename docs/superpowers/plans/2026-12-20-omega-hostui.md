# Omega HostUI Implementation Plan

> Use Superpowers executing-plans or subagent-driven-development. Review each milestone before accepting the next.

**Goal** · Let analysts inspect evidence, processing failures and linked views through one accessible shell.

**Architecture** · HostUI consumes Core’s authorized registry, run projections and link resolver. Approved solutions mount into owned view slots. Views synchronize through a scoped selection and playback controller. Capacitor packages the mobile client.

**Tech stack** · Node.js 26, TypeScript, React, Angular, Capacitor, Three.js, Google Maps and PostGIS-backed queries.

**Spec** · [HostUI](../../../SPEC.md) and [shared scenario](https://github.com/calvinvette/omega-platform/blob/main/docs/specs/spec-omega-platform/contracts.md#reference-scenario).

## Global constraints

Use the same authorization boundary for pointer, keyboard, WebMCP and mobile actions. Never expose the broker or privileged native bridge to a remote view.

**Review recorded 24 December 2026** · See the [verification matrix and release checks](../../verification.md). Checked items cover the HostUI implementation and the Stack trial. Core and the two peer solutions use the proposed contracts with reference data. The browser tests use simulated device sizes.

## Review focus

Test stale registrations, duplicate partial results, unauthorized log entry points, playback feedback loops and role changes while the mobile app is suspended.

## 1. Shell and adapters · UI-1, UI-6

- [x] Create `src/registry/client.ts`, `src/shell/App.tsx` and `tests/registry.test.ts`. Start with a denied manifest, duplicate revision and interrupted subscription. Fetch the authorized snapshot on startup or gap. Check package identity before loading. Unmount and purge state on revocation.
- [x] Define `mount(element, context) -> {update, dispose}` in `src/adapters/contract.ts`. Add React and Angular fixtures and a framework-neutral sample for JavaScript, jQuery, Svelte or Vue contributors. Assert that switching workspace disposes handlers, requests and prior selection. Test a remote that fails to mount without losing the rest of the page.
- [x] Add authorized proxy and WebMCP command tests. Expose `npm test` and `npm run test:e2e`. Commit after a headless browser confirms no unauthorized controls, responses or previews.

## 2. Worklist and pipeline visualizer · UI-2, UI-3

- [x] Create `src/worklist/ViewState.ts` with ordered sort keys, filters, column order, visibility, page and page size. Test round-trip, empty results, invalidated columns and revoked shared views. Re-evaluate the query under the viewer’s permissions.
- [x] Build `src/pipeline/RunView.tsx` and `ErrorWorklist.tsx` against Core R1 fixtures. Render search coverage independently of document totals. Provide stage and attempt filters, unresolved-only toggle, safe error code, correlation ID and permission-checked detail links. Verify partial coverage survives retry and stale projections show their age.
- [x] Compare the [existing Airflow views](https://airflow.apache.org/docs/apache-airflow/2.11.0/ui.html) with a task processing several documents. Add `src/pipeline/airflow.ts` for authorized task drill-down when a mapping exists. Simulate a missing DAG, a denied user and a green task with incomplete input. HostUI must still explain progress. Commit the visualizer within this package.

## 3. Linked analysis · UI-4, UI-5

- [x] Add `src/context/selection.ts` with workspace, verified references, UTC range, origin and revision. Use `tests/sync.test.ts` to prove one update per linked panel, no feedback loop and no updates after unlinking. Cover daylight-saving transitions and month boundaries.
- [x] Implement `src/time/` calendar, horizontal and vertical timelines, multicolumn and merged tracks, summary buckets and shared transport. Test 1, 3 and 12 months, pause, reverse and forward seek, speed, next message, reset and end-of-stream behavior. Exercise both solution launch actions.
- [x] Add graph, maps, spreadsheets and reconstruction in `src/views/` with reusable controls in `packages/components/`. Test multi-select to worklist, timestamped pins and gaps, accessible alternatives, XLSX edit round-trip and presentation viewing. Verify 2D, isometric and Three.js views share event times. Require an explicit recorded/inferred marker, test export coordinates, and validate the optional Maps and Slides adapters using isolated fixtures.
- [ ] Confirm live provider settings, any model inputs and the required export formats before enabling them for real evidence.

## 4. Mobile release · UI-6

- [x] Add `capacitor.config.ts`, `ios/` and `android/`. Recheck session and workspace before rendering on resume. Block native actions from unapproved content. Exercise revoked links and network loss without persisting private evidence by default.
- [x] Run the client suite against each standalone reference solution, both together and a failed remote. Attach screenshots using fictional data and accessibility results.
- [ ] Test a tablet and phone on each OS with touch, external keyboard, theme changes and reduced motion. Repeat suspension, offline and revocation checks on the signed builds.
- [ ] Obtain human package and store review before distribution.
