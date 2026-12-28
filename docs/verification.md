# HostUI verification

The 24 December 2026 review exercised the [HostUI requirements](../SPEC.md) with fictional records, the Stack gateway and a registered pipeline runtime. The [implementation plan](superpowers/plans/2026-12-20-omega-hostui.md) keeps device and provider checks open. The [demo walkthrough](../README.md#try-the-linked-views) runs without any credentials.

The December 28 checkpoint adds [identity validation](../tests/identity.test.ts) and a [connected browser procedure](TESTING_PLAN.md) for Keycloak and Factory. The original token trial below remains reproducible in isolation.

## Coverage

| Requirement | Behavior checked | Repeatable evidence |
| --- | --- | --- |
| UI-1 · Registry and adapters | One approved entry, strict package identity, revision gaps and duplicates, mount failure, disposal, loss of access and restart. Authorized proxy and WebMCP actions disappear on revocation. The standalone samples use Angular and the framework-neutral lifecycle. The reference solutions use React. | [Lifecycle](../tests/lifecycle.test.ts), [registry](../tests/registry.test.ts), [Vite proxy](../tests/vite.test.ts), [interoperability](../tests/stack.spec.ts) |
| UI-2 · Pipeline | R1 has three searches and two distinct documents. D2 retains both attempts. Successful processing leaves partial search coverage visible. A denied log, a missing task mapping and an abandoned Airflow request cannot hide the available run. A foreign run clears it. | [Projection](../tests/projection.test.ts), [monitor](../tests/workspace.spec.ts), [gateway and inbox](../tests/stack.spec.ts) |
| UI-3 · Saved work | Ordered sorts, filters, columns, page and page size survive reopening. A shared query is evaluated for the recipient. A revoked link or narrower scope clears previously visible results. The phone and tablet tests reopen the desktop query. | [View state](../tests/workspace.test.ts), [shared queries](../tests/stack.spec.ts) |
| UI-4 · Linked selection | Graph selection opens related records. Linked panels receive one change per revision. Unlinking preserves independent ranges. The W1 peer fixtures each run alone and together. Their single-use links recheck the caller, participant, source, target and expiry. | [Selection](../tests/sync.test.ts), [linked views](../tests/workspace.spec.ts), [peer scenarios](../tests/stack.spec.ts) |
| UI-5 · Time and content | UTC boundaries, leap day, 1/3/12 months, timeline tracks, seeking, speed and replay. Map pins distinguish observed and estimated positions. Inferred movement stops at gaps. Plan, isometric and shaded views share the same event coordinates. XLSX edits survive export. | [Time controls](../tests/time.spec.ts), [movement](../tests/motion.test.ts), [Maps adapter](../tests/maps.spec.ts), [floorplan](../tests/components.spec.ts), [workbooks and presentations](../tests/content.spec.ts) |
| UI-6 · Web and mobile | Keyboard navigation, touch-sized layouts, dark and light themes, reduced motion, credentials cleared on suspension, fresh access after reconnect and restricted native origins. Both Capacitor projects receive the production bundle. | [Component checks](../tests/components.spec.ts), [phone](../tests/workspace.spec.ts), [resume and role change](../tests/stack.spec.ts), [Android assets](../android/app/src/test/java/org/omega/platform/hostui/PackagedAssetsTest.java) |

## Reproduce the browser review

Use Node 26 and Python 3.11 or later with `omega-stack` beside `omega-hostui`. Install the two Playwright browsers and their system libraries. From this directory's repository root run the following commands.

```sh
npm ci
npm run typecheck --workspace @omega/hostui-components
npm test
npm exec -- playwright install chromium webkit
for browser in chromium webkit
do
  STACK_INTEROP=1 PLAYWRIGHT_HTML_OPEN=never PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/$browser \
    npm run test:e2e -- --browser="$browser" --workers=2 --reporter=list,html || exit 1
done
npm run mobile:sync
```

Use `npm exec -- playwright show-report playwright-report/chromium` or substitute `webkit`. Reports include screenshots and `accessibility-light.json` and `accessibility-dark.json` under the tablet checks. The local reports, browser binaries, generated web assets and `.env.local` stay out of Git.

Both engines checked 11 views per theme using axe's WCAG 2.0 and 2.1 A and AA tags. No violations were reported. The map scale, north indicator and four floorplan labels needed a separate contrast check because the backgrounds include grid lines. The rendered text and the grid colors at intersections gave ratios of at least 8.8 to 1 in both themes. The automated review does not replace screen reader or physical device testing.

## Stack trial

The browser suite starts the actual gateway and runtime handlers on private loopback ports. It uses a temporary registry, a deterministic readiness probe, a local delivery callback and fictional peer providers. The separate container trial used the [Stack setup](https://github.com/calvinvette/omega-stack/blob/main/deploy/HOSTUI.md), the Node 26 web image, a pipeline image, PostgreSQL with PostGIS, Kafka and a persistent SQLite volume on a dedicated Podman network.

1. The runtime registered its approved manifest and received HTTP 202. An operator saw one **Omega Stack** entry. **Check pipeline** returned **Pipeline ready**. A viewer could not run that action or request the error log.
2. PostGIS returned four demo observations to the operator. The viewer saw only M01 and M02 records. Seeking to 10:30 UTC showed the inferred position between two fixes and retained the estimated location's 125 m uncertainty.
3. Replaying the same error twice after opt-in produced one `pipeline.issue` receipt. The review action filtered the log to `corr-7`. The broker envelope omitted document contents, tokens and recipient identity.
4. Unloading the last runtime removed its entry. Recreating the containers restored the saved worklist and registered a new instance. Events used `omega.lifecycle.v1` and `omega.notifications.v1`.
5. With just the broker stopped, the gateway still accepted renewals and executed readiness. After Kafka returned at a different address, all pending renewals and one new issue reached the broker. Consumer lag returned to zero without replacing either application container. Event IDs remain stable across retries. Consumers must tolerate duplicates.

## Before distribution

- Run signed builds on an iPhone, iPad, Android phone and Android tablet. Use touch and external keyboards. Switch themes, enable reduced motion and verify VoiceOver or TalkBack. Suspend the app, revoke a link or change roles on another device, then resume with and without network access. The app must require fresh authorization before showing private views. Repeat against the intended HTTPS gateway and complete human package and store review.
- Replace the reference Core registry and W1 peer fixtures with independently deployed, approved packages when available. Verify identity, runtime approval, shared views, link expiry and a failed peer in the target environment. The trial uses distinct development tokens and one local state volume.
- Confirm provider access and policy before using a live Google map, a published Slides deck or an Airflow endpoint. Tests intercept these integrations locally. Google Sheets, offline evidence storage, model ingestion and renderer-specific exports remain open product decisions. Floorplans export timestamped JSON coordinates.
