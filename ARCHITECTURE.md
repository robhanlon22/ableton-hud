# Ableton HUD architecture

## From Live to the counter

1. The `LiveAPI.amxd` device exposes a WebSocket endpoint. The
   [bridge](src/main/ableton-live-bridge/index.ts) connects the client,
   [guarded reads](src/main/ableton-live-bridge/live-access.ts) and
   [payload normalizers](src/main/ableton-live-bridge/normalizers.ts).
   The default endpoint is `ws://127.0.0.1:9001/ableton-live`.
2. [BridgeSession](src/main/ableton-live-bridge/session.ts) subscribes to song,
   track, scene and clip changes. It uses the [counter](src/main/counter/index.ts)
   to convert beat positions and time signatures into display values.
   Track lock defers selection changes until unlock. A disconnect invalidates
   pending reads, clears subscriptions and resets the display before reconnecting.
3. [Electron main](src/main/app/index.ts) adds window state and validates the
   result against the [shared schema](src/shared/ipc/index.ts). It
   [compares snapshots](src/main/app/hud-state-equality.ts) to avoid sending
   duplicate updates.
4. [Preload](src/preload/hud-api/index.ts) exposes `window.hudApi` through
   `contextBridge`. The [renderer hook](src/renderer/src/app/hud/use-hud-app-state.ts)
   reads the initial snapshot and listens for updates. The
   [HUD surface](src/renderer/src/app/hud/surface.tsx) draws the counter,
   metadata, transport badge and controls.

## From a control back to main

Mode, track lock, floating and compact controls call the preload API. Main
validates the requests, updates the bridge or window, and saves
[preferences](src/main/preferences/index.ts) in `hud-preferences.json`
under Electron's user data directory. At startup, the bridge and window use
the same saved settings. Reopening the window reloads them from disk.

The renderer measures the compact panel
and sends its dimensions to main. While the resize is pending, incoming
playback snapshots can still carry the previous layout. The renderer keeps
the requested layout until main confirms it. Main preserves the expanded
window bounds to restore them when the user leaves compact mode.

See [HUD behavior](docs/product-specs/hud-behavior.md) for the expected states
and [quality checks](docs/QUALITY.md) for the test setup.
