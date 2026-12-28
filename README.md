# Omega HostUI

The web and mobile shell for [Omega Platform](https://github.com/calvinvette/omega-platform) combines a pipeline monitor with linked worklists, maps, timelines, reconstructions and document viewers. The standalone demo uses fictional data. The [Stack trial](https://github.com/calvinvette/omega-stack/blob/main/deploy/HOSTUI.md) adds a registered solution, persistent queries, scoped access and an opt-in issue inbox.

## Run the demo

Use **Node.js 26** from this directory. `.nvmrc` selects the major version for nvm users.

```sh
npm ci
npm run dev
```

Open [localhost:5184](http://localhost:5184/). The development server binds to `0.0.0.0` on port 5184. Use it on a trusted network. To allow a LAN or Tailscale DNS name, add `HOSTUI_ALLOWED_HOSTS=workstation.example.ts.net` to the ignored `.env.local` and restart Vite. Use a comma-separated list of exact hostnames without schemes or ports. Keep machine-specific names out of source control.

### Try the linked views

1. In **Pipeline monitor**, open **Supplemental index** to see a completed search with no matches. Compare it with partial coverage. Clear **Active only** to inspect the resolved extraction error, its correlation ID and both attempts at D2. The retry leaves the search partial.
2. In **Graph**, select one or more participants using the scene or named controls. Open their **Worklist**. Change sort priorities, filters, column order and page size, then save a query. Demo saves last for this session.
3. Use **Compare with** to open a calendar and timeline together. Scrub or seek to a UTC timestamp. Clear **Link time ranges** to give the second view independent playback.
4. Pair **Map** with **Message replay**. Seek to 15 December 2026 at 10:30 UTC to see an inferred position between two fixes. The numbered list works without Google Maps. **Floorplan** lets you draw walls, record positions at event times, change perspective and export JSON coordinates.
5. **Spreadsheet** edits local XLSX workbooks up to 10 MB. Export to keep edits. **Presentation** accepts published Google Slides links. Web embeds use a sandbox and native apps open approved links externally.
6. **Solutions** hosts framework-neutral and Angular samples. The shell and approved adapters use the [component workspace](packages/components/README.md). The React adapter is also exercised by the two reference solution fixtures.

## Connect a Stack solution

Check out `omega-stack` and `omega-hostui` as siblings. Follow `omega-stack/deploy/HOSTUI.md` to configure the trial. The built Stack gateway serves the UI and API together on [localhost:3000](http://127.0.0.1:3000/). Open **Solutions**, enter the operator token and choose **Check pipeline**. The registered navigation entry and WebMCP readiness command follow the same grant.

For local development against that gateway, run the following command on the gateway machine.

```sh
HOSTUI_GATEWAY=http://127.0.0.1:3000 npm exec -- vite --host 127.0.0.1 --port 5185 --strictPort
```

The development proxy accepts a loopback target and forwards workspace API calls and the Stack readiness action. The machine registration endpoint stays on the Stack network. Keep operator and runtime tokens out of Vite environment files. The browser retains the session credential in memory, drops it when hidden or offline, and fetches a new authorized snapshot on reconnect.

## Optional integrations

- Set `VITE_GOOGLE_MAPS_KEY` and `VITE_GOOGLE_MAPS_ID` at web build time to enable the opt-in [Google Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/advanced-markers/start). The key is visible to browsers. Restrict it to the approved origins and API. The coordinate plot works locally and on mobile without a key.
- An operator can map an authorized Airflow task through the gateway. Airflow's [Grid, Graph and task views](https://airflow.apache.org/docs/apache-airflow/2.11.0/ui.html) explain scheduler execution. One successful task can process several documents from a partial search. The [run projection](src/pipeline/projection.ts) tracks coverage and distinct document attempts separately. Missing or denied task links leave that review available.

## Build and test

```sh
npm run typecheck --workspace @omega/hostui-components
npm test
npm run build
npm exec -- playwright install chromium webkit
npm run test:e2e
npm run test:stack
STACK_INTEROP=1 npm run test:e2e -- --browser=webkit
```

The Stack suite needs Python 3.11 or later and the sibling `omega-stack` checkout. It runs the actual HTTP handlers on ephemeral loopback ports with a temporary registry, deterministic database probe and fictional peer providers. Add `--reporter=html` to Playwright to retain the attached screenshots. See [verification and remaining release checks](docs/verification.md).

## Mobile

```sh
VITE_HOSTUI_API_ORIGIN=https://gateway.example.org npm run mobile:sync
```

This builds the web assets and synchronizes the [iOS](ios/) and [Android](android/) projects. Omit the origin to build the offline demo. A connected native build requires a fixed HTTPS origin without a path, credentials or query. [Capacitor app state events](https://capacitorjs.com/docs/apis/app) and browser visibility changes clear the session on suspension. The shell saves theme preference only. Review device behavior and approve the package before distribution.

- [Specification](SPEC.md)
- [Implementation plan](docs/superpowers/plans/2026-12-20-omega-hostui.md)
- [Proposed API and event contracts](https://github.com/calvinvette/omega-platform/blob/main/docs/specs/spec-omega-platform/contracts.md)
- [MIT license](LICENSE)
