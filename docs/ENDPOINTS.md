# HostUI gateway requests

The browser uses the current origin. Capacitor uses a fixed build-time HTTPS origin. [The client](../src/registry/client.ts) calls known paths, disallows redirects and sends the current bearer credential on protected requests. The registered runtime and machine registration API remain private to Stack.

| Method | Gateway path | Use |
| --- | --- | --- |
| GET | `/api/identity` | Public issuer, web client, canonical origin and Factory link. A disabled installation can return 404. |
| GET | `/v1/workspaces/stack/solutions` | Authorized revision, permissions, subject when signed in, scoped demo IDs and approved entries. |
| GET | `/api/solutions/omega-stack/pipeline.readiness` | Execute the registered readiness check. HTTP 503 indicates unavailability. |
| GET | `/v1/workspaces/demo/ask` | [AskΩ](ASK_OMEGA.md) catalog of visible documents, agents, choices and saved preferences. All chat routes require `ask.use`. |
| POST | `/v1/workspaces/demo/ask/preferences` | Save `corner` or `agent` and allowed `options` for the account. |
| POST | `/v1/workspaces/demo/ask/turns` | Send `agent`, `question` and `selection` IDs. Optional `attachments` identify static documents. Session `options` apply to this turn. Send `thread` and `revision` together to continue. |
| GET | `/v1/workspaces/demo/ask/threads` or `/v1/workspaces/demo/ask/threads/{id}` | List authorized chats or fetch turns. Pass the returned `before` cursor to page back. |
| GET, POST | `/v1/workspaces/demo/views` | List visible definitions or save a query. |
| GET, DELETE | `/v1/workspaces/demo/views/{id}` | Open or delete. Send the expected version on deletion. |
| POST | `/v1/workspaces/demo/views/{id}/share` | Set `shared` with the current `version`. |
| GET | `/v1/workspaces/demo/locations` | Scoped location observations. |
| GET | `/v1/workspaces/demo/runs/R1` | Search coverage and processing attempts for the demonstration run. |
| GET | `/v1/workspaces/demo/errors` | Authorized error details. |
| GET | `/v1/workspaces/demo/errors/{eventId}/airflow` | Resolve an operator-configured scheduler task. |
| GET, POST | `/v1/workspaces/demo/notifications` | Read the inbox, update `enabled` or request the trial replay for `ev-45`. |

The [identity adapter](../src/registry/identity.ts) uses the discovered issuer for browser authorization, refresh and logout. Never send a token to a component, peer link, scheduler URL or Factory by query string. Factory opens its own client session.

[The AskΩ client](../src/ask/service.ts) calls the same gateway. A change in `askScope` in the registry snapshot invalidates the active session even if the role is unchanged. The server owns all core prompts and endpoint credentials. An older gateway without `ask.use` leaves the chat launcher hidden.

## Peer fixtures

The optional [W1 client](../src/registry/peers.ts) discovers peer solutions, requests filtered records by solution ID and creates and resolves single-use links. These routes are supplied by the [test fixture](../tests/peers.py). Missing peers must leave the Stack solution usable. See [interoperability tests](../tests/stack.spec.ts) for stale links, revocation and cross-workspace checks.
