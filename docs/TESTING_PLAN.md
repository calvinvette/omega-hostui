# HostUI test plan

Use Node 26 and a clean install. Run steps sequentially. Playwright builds its own `dist` and concurrent builds can remove chunks before the browser loads them.

```sh
npm ci
npm run typecheck --workspace @omega/hostui-components
npm test
npm run build
npm exec -- playwright install chromium webkit
npm run test:e2e -- --workers=2
npm run test:stack -- --workers=2
STACK_INTEROP=1 npm run test:e2e -- --browser=webkit --workers=2
```

The last two runs require a sibling `omega-stack` checkout and Python 3.11 or later. A standalone run skips Stack-only scenarios. Install browser system dependencies on the runner. See [verification](verification.md) for evidence collection, prior coverage and the mobile distribution checklist.

| Change | Gate |
| --- | --- |
| Renderer, adapters or state | Exercise the lifecycle, failed mount, stale snapshot, independent linked panels, playback and cleanup. Check keyboard, phone and tablet layouts. |
| Workbooks, documents or spatial views | Test local XLSX import and export, provider origin controls, inferred locations, time gaps and the offline plot. |
| AskΩ | [Connected browser scenarios](../tests/ask-stack.spec.ts) exercise mention completion, primary selection and pop-out sync, movement, MRU and history, two-browser MCP preferences, citation safety, viewer denial and policy withdrawal. Also try a blocked pop-up, an offline transition and a 320 px viewport. |
| Registry or gateway | Verify availability, compatibility and grants before execution. Unload the runtime, revoke access, sever the network and confirm stale actions and shared data disappear. |
| Identity | Run [adapter tests](../tests/identity.test.ts). Reject a changed subject, malformed configuration and cross-host URLs. Verify the two packaged origins can discover public settings while arbitrary origins receive no CORS permission. |
| Release | Run the matching Stack container trial and test the signed app on each target device. Keep vendor and human approvals separate from the automated gates. |

## Connected browser check

Start [the HTTPS deployment](DEPLOYMENT.md). From the sibling Identity project run its development `make acceptance` target with the browser environment specified in its test plan. Verify registration, mail, TOTP, a linked provider sign-in, one saved view under the same UUID, Factory viewer denial and operator access, logout and revocation. Confirm password recovery still asks for the enrolled authenticator. Never capture temporary credentials in screenshots. On the optional Vite service verify that hot reload uses a trusted secure WebSocket.
