# Omega HostUI code atlas

HostUI links analysis views in a web or Capacitor shell. Start in [main.tsx](../src/main.tsx) and [App.tsx](../src/shell/App.tsx). For a new component, start in the [component workspace](../packages/components/README.md). For an unavailable solution, follow the session and package checks below before investigating the renderer.

## Runtime boundary

![The browser reaches the Stack bundle and API or a standalone demonstration. Identity and Factory use separate clients.](diagrams/architecture.png)

[Architecture source](diagrams/architecture.mmd)

The standalone build can run on fictional records. In the connected deployment, the Stack gateway serves the browser bundle and controls access to the registered runtime. The browser never receives a machine registration credential. Native builds package assets locally and use a fixed HTTPS API origin.

## Source map

![Shell, registry, view modules and the reusable component package](diagrams/modules.png)

[Module diagram source](diagrams/modules.mmd)

| Change | Start here | Invariant |
| --- | --- | --- |
| Navigation, layout or theme | [Shell](../src/shell/), [styles](../src/styles.css) | Preserve keyboard, narrow viewport, contrast and reduced motion behavior. |
| Selection and replay | [Workspace](../src/workspace.ts), [selection](../src/context/selection.ts), [transport](../src/time/Transport.tsx) | Linked updates have one revision. Unlinked time windows remain independent. |
| Login, grants and API calls | [Registry](../src/registry/), [client](../src/registry/client.ts) | Scope credentials to the host and discard stale subjects. |
| Component adapter | [Lifecycle](../packages/components/lifecycle.ts), [panel](../packages/components/Panel.tsx), [adapters](../src/adapters/) | Mount reviewed code only. Dispose mounts when grants change. |
| Spatial and time views | [Views](../src/views/), [scene](../packages/components/Scene.tsx), [motion](../packages/components/motion.ts) | Keep observation, inference and uncertainty distinct. Never interpolate across a disallowed gap. |
| Documents and workbooks | [Content](../src/views/Content.tsx), [grid](../packages/components/WorkbookGrid.tsx) | Keep local workbook edits exportable. Pin presentation origins. |
| AskΩ | [Dialog](../src/ask/AskOmega.tsx), [prompt](../src/ask/Prompt.tsx), [service](../src/ask/service.ts), [answers](../src/ask/Answer.tsx) | Share one worklist selection across windows. Clear active state on access changes. Enforce grants and resolve documents in the gateway. |
| Pipeline or saved queries | [Pipeline](../src/pipeline/), [worklist](../src/worklist/) | Separate search coverage from document attempts. Re-evaluate shared views for the reader. |
| Packaging | [Vite](../vite.config.ts), [Capacitor](../capacitor.config.ts), [development container](../deploy/dev.py) | Use Node 26. Keep private configuration outside build contexts. |

## Sign-in and authorization

[Identity discovery](../src/registry/identity.ts) accepts a same-host HTTPS configuration. Only the canonical web origin runs the OIDC adapter. [Account](../src/registry/Account.tsx) links to provider management and Factory. [Session](../src/registry/Session.tsx) applies the authorized registry response. An incompatible package must never enable execution.

![Authorization code exchange and subject verification](diagrams/signin.png)

[Sign-in source](diagrams/signin.mmd)

## Component lifecycle

A catalog entry identifies a bundled implementation. Each slot owns its mount element. React and Angular adapters obey the same update and disposal contract as a framework-neutral package. Host callbacks mediate commands.

![Grant check, mount, linked state updates and disposal](diagrams/lifecycle.png)

[Lifecycle source](diagrams/lifecycle.mmd)

## From graph to saved query

The query captures selection, filter, ordered sort keys, layout and paging. The Stack trial stores definitions and checks versions. A recipient’s record scope applies again on open.

![Selection, query persistence and sharing](diagrams/worklist.png)

[Worklist source](diagrams/worklist.mmd)

## From a worklist to an answer

[AskΩ](ASK_OMEGA.md) mounts only with `ask.use`. A [secondary window](../src/ask/window.ts) hosts a portal into the same React tree. The [launcher](../src/ask/Launcher.tsx) and local prompt recall use a browser store scoped to the current access digest. The gateway persists the conversation and [account preferences](../src/ask/Preferences.tsx). Only the gateway calls an external agent or MCP server.

![Question, worklist synchronization, agent calls, persistence and citations](diagrams/ask.png)

[AskΩ source](diagrams/ask.mmd)

## From error to inbox

[Projection](../src/pipeline/projection.ts) retains attempt history. [IssueInbox](../src/pipeline/IssueInbox.tsx) opens the relevant error worklist even when the scheduler link is unavailable. Kafka receipt handling lives in Stack.

![Opt-in, broker delivery, receipt and review](diagrams/inbox.png)

[Inbox source](diagrams/inbox.mmd)

## Build and change checks

Follow the [quickstart](QUICKSTART-DEVELOPER.md) and [test plan](TESTING_PLAN.md). Run the component typecheck, unit suite and build before browser suites. Test grant and scope changes against the [gateway routes](ENDPOINTS.md). Changes to public origins also require [deployment](DEPLOYMENT.md) and connected sign-in checks. Update each Mermaid file and its rendered PNG together.
