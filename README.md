# Omega HostUI

The web and mobile shell for [Omega Platform](https://github.com/calvinvette/omega-platform) combines a pipeline monitor with linked worklists, maps, timelines, reconstructions and document viewers. The standalone demo uses fictional data. The [Stack trial](https://github.com/calvinvette/omega-stack/blob/main/deploy/HOSTUI.md) adds a registered solution, persistent queries, scoped access, [AskΩ document chat](docs/ASK_OMEGA.md) and an opt-in issue inbox.

Start with the [code atlas](docs/CODE_ATLAS.md), [developer quickstart](docs/QUICKSTART-DEVELOPER.md), [deployment guide](docs/DEPLOYMENT.md), [API reference](docs/ENDPOINTS.md) or [test plan](docs/TESTING_PLAN.md). See [progress](PROGRESS.md) and [changes](CHANGELOG.md) for the current checkpoint.

## Run the demo

Use **Node.js 26** from this directory. `.nvmrc` selects the major version for nvm users.

```sh
npm ci
npm exec -- vite --host 127.0.0.1 --port 5184 --strictPort
```

Open [the local demo](http://127.0.0.1:5184/). `npm run dev` binds to all interfaces. For LAN or VPN access use the [container with external TLS](docs/DEPLOYMENT.md) instead. It allows the certificate hostname explicitly. For custom development proxies, `HOSTUI_ALLOWED_HOSTS` in ignored `.env.local` accepts exact comma-separated DNS names without schemes or ports. Never use a wildcard.

### Try the linked views

1. In **Pipeline monitor**, open **Supplemental index** to see a completed search with no matches. Compare it with partial coverage. Clear **Active only** to inspect the resolved extraction error, its correlation ID and both attempts at D2. The retry leaves the search partial.
2. In **Graph**, select one or more participants using the scene or named controls. Open their **Worklist**. Change sort priorities, filters, column order and page size, then save a query. Demo saves last for this session.
3. Use **Compare with** to open a calendar and timeline together. Scrub or seek to a UTC timestamp. Clear **Link time ranges** to give the second view independent playback.
4. Pair **Map** with **Message replay**. Seek to 15 December 2026 at 10:30 UTC to see an inferred position between two fixes. The numbered list works without Google Maps. **Floorplan** lets you draw walls, record positions at event times, change perspective and export JSON coordinates.
5. **Spreadsheet** edits local XLSX workbooks up to 10 MB. Export to keep edits. **Presentation** accepts published Google Slides links. Web embeds use a sandbox and native apps open approved links externally.
6. **Solutions** hosts framework-neutral and Angular samples. The shell and approved adapters use the [component workspace](packages/components/README.md). The React adapter is also exercised by the two reference solution fixtures.

## Connect a Stack solution

Check out `omega-stack` and `omega-hostui` as siblings. Follow `omega-stack/deploy/HOSTUI.md` to configure the trial. The Stack gateway serves the built UI and API together. On an Identity installation, open the canonical HTTPS gateway, sign in and complete the authenticator challenge. Use the account menu to link providers or open Factory. A Stack operator can open **Solutions** and choose **Check pipeline**. The registered entry and WebMCP command follow the same grant.

For the independent token trial open [the loopback gateway](http://127.0.0.1:3000/) and enter the operator token in **Solutions**. Keep tokens out of URLs, screenshots and tracked files.

For local development against that gateway, run the following command on the gateway machine.

```sh
HOSTUI_GATEWAY=http://127.0.0.1:3000 npm exec -- vite --host 127.0.0.1 --port 5185 --strictPort
```

The development proxy accepts a loopback target and forwards workspace API calls and the Stack readiness action. The machine registration endpoint stays on the Stack network. Keep operator and runtime tokens out of Vite environment files. The browser retains the session credential in memory, drops it when offline or when the workspace and any detached chat are both hidden, and fetches a new authorized snapshot on reconnect.

## AskΩ

On a connected gateway with `ask.use`, select records in **Worklist**, open **Ω** at the lower right and type `@` to add a file by name. Expand the dialog or pop it out while browsing. [The AskΩ guide](docs/ASK_OMEGA.md) covers keyboard recall, citations, saved conversations, pinned documents and per-agent settings. The default operator reader uses local excerpts. A deployment can also connect GraphRAG and Chat Completions agents with approved MCP servers.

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
