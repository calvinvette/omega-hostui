# HostUI progress

## 2026-12-28

### Completed

- Connected the web shell to Omega Identity with PKCE, an account menu, provider links and role-aware Stack discovery. Confirmed the same saved query after sign-in through linked providers.
- Served the optional Node 26 developer workspace from a container on loopback behind HTTPS. Verified the secure WebSocket in Chromium.
- Passed the component typecheck, 22 unit tests and the web build. Ran 14 standalone and 11 Stack cases in Chromium and all 25 in WebKit.
- Published the [code atlas](docs/CODE_ATLAS.md), [API map](docs/ENDPOINTS.md) and [deployment guide](docs/DEPLOYMENT.md).

### In progress

The connected trial uses the Stack gateway, a single registry volume and controlled reference peers. The installed app points to the secure web origin for interactive sign-in.

### Blockers

Signed physical device review and production provider approval remain open. The browser demo needs neither.

### Next

Run [the device and accessibility checklist](docs/verification.md#before-distribution) and repeat the peer interoperability suite as independent solution packages become available.
