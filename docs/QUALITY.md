# Quality checks

Install [Node and pnpm](../README.md#develop-locally) and `pre-commit`.
Run these commands from the repository root to install dependencies and Chromium.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

## Dependency updates

pnpm requires packages to be at least seven days old, including transitive
dependencies in the lockfile. Renovate waits seven days and groups npm minor
and patch updates. Check the [Dependency Dashboard](https://github.com/robhanlon22/ableton-hud/issues/9)
for pending updates and versions blocked by closed PRs.

For an urgent fix to a high or critical CVE, verify the upstream advisory and
list only the patched `package@version` under `minimumReleaseAgeExclude` in
[pnpm-workspace.yaml](../pnpm-workspace.yaml). Record the CVE and removal date
beside the entry. Run the frozen install and `pnpm audit` to verify the change.

The [pnpm overrides](../pnpm-workspace.yaml) keep both packaging paths on
`tar` 8. `node-gyp` 12 expects the old stream API, so Electron's rebuild worker
needs [node-gyp 13.2 or later](https://github.com/nodejs/node-gyp/releases/tag/v13.2.0).
Remove those two overrides when `pnpm why tar` shows both paths use version 8 or later
without them.

Keep Electron Builder and `@electron/universal` on the same version of
`@electron/asar`. ASAR 3 uses a callback API that patched `glob` releases
no longer support. The Windows build uses NSIS, so pnpm skips the Squirrel
peer that pulls in `glob` 7. When upgrading Electron Builder, check which
overrides are still needed with `pnpm audit` and build both targets.

When the lockfile, workspace settings or [native rebuild test](../scripts/test-native-rebuild.mjs)
change, CI compiles a small addon and loads it in Electron on both platforms.
To repeat the check locally, install the [node-gyp prerequisites](https://github.com/nodejs/node-gyp#installation)
and run `node scripts/test-native-rebuild.mjs` after `pnpm run test:e2e`.

## Local checks

| Change                                            | What to run                                                       | What it verifies                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Any change                                        | `pre-commit run --all-files`                                      | Formatting, lint, types, required documentation references and the full coverage suite |
| Renderer, preload, Live bridge or window behavior | `pnpm run test:e2e`                                               | The built Electron app against the fake WebSocket server                               |
| Packaging                                         | `pnpm run dist:mac` or `pnpm run dist:win` on the target platform | Universal macOS app or Windows x64 NSIS installer                                      |

[Pre-commit](../.pre-commit-config.yaml) runs Oxfmt and Oxlint with fixes.
Review any edits and rerun the hook if it changed files. To check the whole
repository without editing files, run these commands.

```sh
pnpm run format:check
pnpm run lint
pnpm run typecheck
```

Use `pnpm run format` to apply [Oxfmt](../.oxfmtrc.json) formatting and import
ordering. `pnpm run lint:fix` applies [Oxlint](../.oxlintrc.json) fixes.
Oxlint runs type-aware rules and rejects warnings and unused disable comments.
The [local rules](../lint-rules/index.js) check JSDoc and test sections.
Their [regression tests](../lint-rules/index.node.test.js) run with Vitest.
The separate type check runs TypeScript 7 with `tsc --noEmit`.

Run `node scripts/validate-harness-docs.mjs` to check required documents and
references.

### Unit and browser tests

`pnpm test` runs [Vitest](../vitest.config.ts) in Node and Chromium with 100%
per-file coverage. Name test files `*.node.test.ts` or `*.browser.test.ts`. Use
`.tsx` for JSX. Keep `// arrange`, `// act` and `// assert` in that order.
For browser tests, use `render` from `vitest-browser-react` and locator assertions.

Vitest shuffles files and tests. To reproduce an ordering failure, set
`VITEST_SEQUENCE_SEED` to the printed seed and rerun `pnpm test`.

### Electron tests

`pnpm run test:e2e` builds the app and installs Electron before the first test.
Each test gets a fresh [Live server](../e2e/fake-ableton-live/server.ts).
Use the [`app` fixture](../e2e/hud/fixtures.ts) for a temporary profile and
automatic shutdown. Tests that control shutdown or relaunch use `fakeServer`
and [launch the app](../e2e/hud/harness.ts) themselves. Run
[Playwright](../playwright.electron.config.ts) with one worker and retain
traces on failure.

On macOS, a helper process can keep Playwright’s pipes open after Electron
exits. If shutdown takes more than five seconds, the harness stops the test
app’s process group and waits for Playwright to finish before removing the
profile. The test that cancels quit deliberately exercises this fallback.

A passing run verifies the simulated transport.
Only a session with the [Max device](../README.md#2-install-the-ableton-bridge)
can verify the connection to Live itself.

## GitHub Actions lockfile

After adding a workflow or changing a `uses:` reference, run
[`gh actions-lock`](https://github.com/github/gh-actions-lock) from the repository root.
Use `$/` for actions in this repository so the lockfile covers their dependencies.

```sh
gh extension install github/gh-actions-lock  # once
gh actions-lock
gh actions-lock --verify
```

Review the commit and repository IDs in [actions.lock](../.github/workflows/actions.lock)
and commit it with the workflow changes. Renovate updates the lockfile with
action upgrades. CI verifies it before the platform builds.

## CI and evidence

[CI](../.github/workflows/ci.yml) uses [shared setup](../.github/actions/setup-ci/action.yml)
and runs lint, tests, Electron tests and packaging on Intel Macs running
macOS 15 and on Windows for pull requests, pushes to `main` and `v*` tags.
Each platform runs all four checks on one runner to avoid waiting for a
separate Mac for each check. CI lint sets `SKIP=test-suite` because the next
step runs coverage. The macOS build includes both Intel and Apple Silicon.

- **UI changes** — Inspect the affected states on both platforms in
  `playwright-artifacts-macos` and `playwright-artifacts-windows`. The smoke
  suite captures playing, stopped, disconnected, remaining and compact.
  macOS captures the window by ID. Windows copies the screen area inside
  its frame bounds. If either fails, the job logs `[hud-screenshot]` and
  Playwright captures the renderer without the native frame. Attach a
  screenshot or recording to the PR.
- **Published report** — Successful Electron tests produce `playwright-blob-report-*`.
  On `main`, CI [stages](../scripts/stage-playwright-blob-reports.sh) and
  merges both platforms' reports for [GitHub Pages](https://robhanlon22.github.io/ableton-hud/).
  To refresh the README, use the [screenshot skill](../.agents/skills/refresh-readme-screenshots/SKILL.md).
- **Releases** — Only `v*` tags stage the [macOS zip](../scripts/package-release-macos.sh)
  and [Windows installer](../scripts/package-release-windows.ps1) with checksums.
  After the checks pass on both platforms, the Ubuntu release job publishes the same run's
  `release-assets-macos` and `release-assets-windows` as an immutable release.
