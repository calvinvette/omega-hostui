# Deploy HostUI

## Registered workspace

Use the versions pinned in a recursive Omega Platform checkout. Build the Stack web image with its sibling HostUI checkout and the Stack pipeline image with the matching approved manifest. The Stack gateway serves both the built bundle and the [fixed API paths](ENDPOINTS.md). Keep its host-side HTTP listener on loopback. Use the Platform TLS gateway for external HTTPS.

1. Follow `omega-stack/deploy/HOSTUI.md` for credentials, persistent state, package approval and startup. Never pass operator, pipeline, client or signing secrets to a Vite build.
2. For shared sign-in, start Omega Identity using the DNS name in the externally managed certificate. From `omega-identity` run `python3 -B -m deploy.connect stack` and recreate the Stack web service with the private connection installed. Select the configured web origin, normally HTTPS on port 3000. Port 8444 is the alternate Identity proxy and can redirect to the canonical origin.
3. Open the registered origin in a browser that trusts the certificate. Confirm `GET /api/identity` agrees with the public origin and issuer. Sign in, enroll the authenticator and use an operator account to invoke **Check pipeline**. Verify a viewer cannot execute it. Use the account links to manage providers and open Factory.
4. For a rollback, restore the matched Stack and HostUI image revisions, package approval and client configuration together. Preserve the gateway data volume. Test discovery, grants and one saved query after the switch.

## Optional Vite container

This developer-only process serves live source edits on 5184. Run the following from `omega-hostui` in a Platform checkout with rootless Podman. Set `TLS_HOST` to the actual certificate hostname. Restrict the interface and firewall to a trusted LAN or VPN. Stop any process already bound to this port first.

```sh
export TLS_HOST=workstation.example.org
python3 -B deploy/dev.py build
python3 -B deploy/dev.py up --host "$TLS_HOST"
python3 -B ../deploy/tls/manage.py up --project hostui --host "$TLS_HOST"
python3 -B ../deploy/tls/manage.py verify --project hostui --host "$TLS_HOST"
```

Open `https://<certificate-host>:5184/`. Check a successful `wss` connection in the browser. The [launcher](../deploy/dev.py) passes the exact allowed hostname, mounts selected sources read-only and maps the host listener to `127.0.0.1:5184`. Only the TLS gateway needs the certificate chain and key. After renewal use `reload` and `verify` with the same project and host. Rebuild the Vite image after lockfile changes.

```sh
python3 -B ../deploy/tls/manage.py stop --project hostui --host "$TLS_HOST"
python3 -B deploy/dev.py stop
```

## Mobile

Run `VITE_HOSTUI_API_ORIGIN=https://gateway.example.org:3000 npm run mobile:sync` for a connected build. Omit the setting for the offline demo. Validate the fixed gateway origin, authorized cross-origin requests and the secure web sign-in link on each target. Native discovery directs the user to the registered web origin. Browser sign-in does not transfer a token to an installed app. See [before distribution](verification.md#before-distribution) for device and accessibility gates.
