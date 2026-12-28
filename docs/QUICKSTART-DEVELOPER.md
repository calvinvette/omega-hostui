# HostUI developer quickstart

Use Node.js 26 and npm at the repository root. `nvm use` reads `.nvmrc` when nvm is installed. The workspace package is installed by the root command.

```sh
node --version
npm ci
npm run typecheck --workspace @omega/hostui-components
npm test
npm exec -- vite --host 127.0.0.1 --port 5184 --strictPort
```

1. Open [the local workspace](http://127.0.0.1:5184/). Check the partial search in **Pipeline monitor** and the resolved retry with **Active only** cleared.
2. Select two people in **Graph**, open **Worklist** and save a sorted query. The standalone session uses fictional data. Follow the [demo walkthrough](../README.md#try-the-linked-views) for maps, replay, workbooks and floorplans.
3. For a new panel, adapt the [component example](../packages/components/README.md#contributing-a-component). Wire the reviewed package into a slot, supply authorized linked state and dispose every resource on close. Exercise a re-render and revocation.
4. Stop Vite and run `npm run build`. For the [Stack trial](../README.md#connect-a-stack-solution), check out the matching `omega-stack` next to this repository and use Python 3.11 or later. Run the [browser gates](TESTING_PLAN.md).

See the [code atlas](CODE_ATLAS.md) for the source map and [deployment](DEPLOYMENT.md) for external TLS, web sign-in and mobile builds. Keep `.env.local`, test traces and private workspaces out of Git.
