# Ableton HUD

[![CI](https://github.com/robhanlon22/ableton-hud/actions/workflows/ci.yml/badge.svg)](https://github.com/robhanlon22/ableton-hud/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/robhanlon22/ableton-hud/graph/badge.svg?token=RQD6XR5RGA)](https://codecov.io/gh/robhanlon22/ableton-hud)
[![Playwright Report](https://img.shields.io/badge/Playwright%20Report-GitHub%20Pages-0969da)](https://robhanlon22.github.io/ableton-hud/)

Ableton HUD shows the current clip position as `Bar:Beat:16th` in a floating
window. Switch between elapsed and remaining time, or collapse the display to
just the counter. The HUD only reads data from Live.

[Download Ableton HUD](https://github.com/robhanlon22/ableton-hud/releases/latest) ·
[Install the Max for Live device](#2-install-the-ableton-bridge) ·
[Controls](#controls) · [Troubleshooting](#troubleshooting) ·
[Develop locally](#develop-locally)

<!-- README_SCREENSHOT_TABLE_START -->
<table align="center">
  <tr>
    <th>State</th>
    <th>macOS</th>
    <th>Windows</th>
  </tr>
  <tr>
    <td>Playing</td>
    <td>
      <img
        src="docs/screenshots/hud-playing-macos.png?v=4e32cc9ebcac"
        alt="Playing HUD on macOS"
        width="370"
      />
    </td>
    <td>
      <img
        src="docs/screenshots/hud-playing-windows.png?v=5b11f797f464"
        alt="Playing HUD on Windows"
        width="370"
      />
    </td>
  </tr>
  <tr>
    <td>Stopped</td>
    <td>
      <img
        src="docs/screenshots/hud-stopped-macos.png?v=abce73af8b41"
        alt="Stopped HUD on macOS"
        width="370"
      />
    </td>
    <td>
      <img
        src="docs/screenshots/hud-stopped-windows.png?v=913106f22c4c"
        alt="Stopped HUD on Windows"
        width="370"
      />
    </td>
  </tr>
  <tr>
    <td>Disconnected</td>
    <td>
      <img
        src="docs/screenshots/hud-disconnected-macos.png?v=2328b82c9239"
        alt="Disconnected HUD on macOS"
        width="370"
      />
    </td>
    <td>
      <img
        src="docs/screenshots/hud-disconnected-windows.png?v=17a89ece6df7"
        alt="Disconnected HUD on Windows"
        width="370"
      />
    </td>
  </tr>
  <tr>
    <td>Remaining</td>
    <td>
      <img
        src="docs/screenshots/hud-remaining-macos.png?v=a31caf20323f"
        alt="Remaining-mode HUD on macOS"
        width="370"
      />
    </td>
    <td>
      <img
        src="docs/screenshots/hud-remaining-windows.png?v=65acffd4a834"
        alt="Remaining-mode HUD on Windows"
        width="370"
      />
    </td>
  </tr>
  <tr>
    <td>Compact</td>
    <td>
      <img
        src="docs/screenshots/hud-compact-macos.png?v=43c09a442bc3"
        alt="Compact counter-only HUD on macOS"
        width="320"
      />
    </td>
    <td>
      <img
        src="docs/screenshots/hud-compact-windows.png?v=3ff3b180464c"
        alt="Compact counter-only HUD on Windows"
        width="320"
      />
    </td>
  </tr>
</table>
<!-- README_SCREENSHOT_TABLE_END -->

## Quick start

### 1. Download and launch the app

Choose the file for your system from [GitHub Releases](https://github.com/robhanlon22/ableton-hud/releases).

- **macOS 13 or later** — Unzip `Ableton-HUD-vX.Y.Z-mac-universal.zip` and open `Ableton HUD.app`.
- **Windows** — Run `Ableton-HUD-vX.Y.Z-windows-x64-installer.exe`, then open Ableton HUD.

The builds are unsigned. macOS may require Control-click → Open, and
Windows may display a SmartScreen warning.

<details>
<summary>Verify a download with SHA-256</summary>

Download the matching `.sha256` file to the same folder. Replace `vX.Y.Z`
with your release tag and run the command there.

On macOS, check that the result says `OK`.

```bash
shasum -a 256 -c Ableton-HUD-vX.Y.Z-mac-universal.zip.sha256
```

On Windows, compare the hash from PowerShell with the one in the checksum file.

```powershell
Get-FileHash .\Ableton-HUD-vX.Y.Z-windows-x64-installer.exe -Algorithm SHA256
Get-Content .\Ableton-HUD-vX.Y.Z-windows-x64-installer.exe.sha256
```

</details>

### 2. Install the Ableton bridge

Both builds require Max for Live. Match `LiveAPI.amxd` to your HUD build.
The links in the last column point to each bridge’s Live requirements.

| HUD build                                                                                                  | Device                                                                                                  | Bridge requirements                                                                |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| v0.2.0 through [v0.2.2](https://github.com/robhanlon22/ableton-hud/releases/tag/v0.2.2) and current source | [LiveAPI.amxd 12.4.0](https://github.com/ricardomatias/ableton-live/blob/v12.4.0/external/LiveAPI.amxd) | [Live 12](https://github.com/ricardomatias/ableton-live/tree/v12.4.0#requirements) |
| [v0.1.7](https://github.com/robhanlon22/ableton-hud/releases/tag/v0.1.7)                                   | [LiveAPI.amxd 12.1.1](https://github.com/ricardomatias/ableton-live/blob/v12.1.1/external/LiveAPI.amxd) | [Live 11](https://github.com/ricardomatias/ableton-live/tree/v12.1.1#requirements) |

On GitHub, choose **Download raw file**. If you ran `pnpm install`, use the
copy in `node_modules/ableton-live/external/LiveAPI.amxd`.

Drag the device onto any track in your Live set and leave it loaded while
using the HUD. When upgrading to `LiveAPI.amxd` 12.4.0, replace the old device in
each set.

### 3. Verify the connection

Launch a clip on the selected track. The counter should advance and flash
on each beat, with a stronger flash on the downbeat. The labels show the
clip, track and scene names in their Live colors when available.

## Controls

Hover over an icon to see what clicking it will do.

| Control               | Action                                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Elapsed / Remaining   | Switch between time played and time left.                                                                                                 |
| Padlock               | **Lock to current track** keeps that track on screen when you select another. **Follow selected track** resumes following your selection. |
| Pin                   | **Allow normal stacking** lets other windows cover the HUD. **Keep on top** makes it float again.                                         |
| Arrows on the counter | **Switch to compact view** hides the labels and footer. **Show full HUD** restores the expanded window.                                   |

The HUD remembers these settings and the window's size and position between launches.

## Troubleshooting

- **Disconnected** — Check that `LiveAPI.amxd` is loaded in the open set.
  The default address is `ws://127.0.0.1:9001/ableton-live`. If the device
  uses a different host or port, set `ABLETON_HUD_LIVE_HOST` or
  `ABLETON_HUD_LIVE_PORT` before launching the HUD. If it still fails,
  reopen the set, reload the device and check for another process using that port.
- **Counter stays at `0:0:0`** — Check that a clip is playing on the track
  the HUD follows. Unlock the track if you want to follow a new selection.
- **Only the counter appears** — Click the arrows in the corner of the
  counter to show the full HUD.

## Develop locally

Use Node.js 22.x (22.22.2 or later), 24.x (24.15.0 or later), or 26 and above.
Use the pnpm 12 version pinned in [package.json](package.json). Current
macOS builds require macOS 13 (Ventura) or later.

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

Use `pnpm run dev:debug` to start the main and renderer debuggers on
available ports. To test against Live, follow the
[bridge setup](#2-install-the-ableton-bridge). Automated tests use a fake server.

### Checks and builds

Install [pre-commit](https://pre-commit.com/#installation) separately.

```bash
pnpm exec playwright install chromium
pre-commit run --all-files
pnpm run test:e2e
```

Use `pnpm run lint` for type-aware Oxlint checks and `pnpm run format:check`
to check formatting with Oxfmt.

Run `pnpm run build` to compile the app. To package it, run `pnpm run dist:mac`
on macOS or `pnpm run dist:win` on Windows.

## Project docs

- [HUD behavior](docs/product-specs/README.md) describes what the display and controls should do.
- [Architecture](ARCHITECTURE.md) follows a Live event from the device to the counter.
- [Quality checks](docs/QUALITY.md) cover individual commands, test reports and releases.

## License

[MIT](LICENSE)
