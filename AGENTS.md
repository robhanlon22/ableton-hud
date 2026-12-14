# Ableton HUD

The HUD displays clip timing and metadata. It reads from Live through a Max
for Live device. Controls change HUD state only.

- [README](README.md) covers setup, including the required `LiveAPI.amxd`.
- [Architecture](ARCHITECTURE.md) traces a Live event to the renderer.
- [Product specs](docs/product-specs/README.md) describe expected behavior.
- [Quality checks](docs/QUALITY.md) list commands and CI artifacts.

## When changing the bridge or IPC

- Preserve the injectable Live client, normalizers and preload API. A disconnect
  must clear stale clip data. Ignore late replies from a prior connection.
- Define channels and schemas in [shared IPC](src/shared/ipc/index.ts).
  Reuse the channel constants in main and preload. Validate incoming
  requests on both sides and validate HUD state before sending it.
  Call `ipcMain.removeHandler(channel)` before registering a handler again.
- When adding a `HudState` field, update its default, schema and
  [equality check](src/main/app/hud-state-equality.ts). An omitted comparison
  can silently suppress an update when only that field changes.

## Validation

Keep TypeScript strict and avoid `Reflect`. Write JSDoc for classes, methods,
functions (including arrows), type aliases and interfaces. Include interface
members and signatures.

Add regression tests in the affected runtime. Use the fake Live server and
isolated profiles for Electron tests. Preserve 100% per-file coverage without
ignore directives.

Update the relevant docs when behavior, scripts or CI change. Run
`pre-commit run --all-files` or verify the installed commit hook passed.
Report the commands and results, including any checks you could not run.
For visible changes, include a screenshot or recording of the affected state.
