# Quality checks

Install [Node and pnpm](../README.md#develop-locally) and `pre-commit`.
Run these commands from the repository root to install dependencies and Chromium.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

## Local checks

| Change                                            | What to run                                                       | What it verifies                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Any change                                        | `pre-commit run --all-files`                                      | Formatting, lint, types, required documentation references and the full coverage suite |
| Renderer, preload, Live bridge or window behavior | `pnpm run test:e2e`                                               | The built Electron app against the fake WebSocket server                               |
| Packaging                                         | `pnpm run dist:mac` or `pnpm run dist:win` on the target platform | Universal macOS app or Windows x64 NSIS installer                                      |

If the installed commit hook passed, the pre-commit check is complete.
[Pre-commit](../.pre-commit-config.yaml) runs Prettier and ESLint with fixes.
Review the diff and rerun if they change files. For faster feedback, use
`pnpm run lint` for zero-warning lint, `pnpm run typecheck` for TypeScript,
or `node scripts/validate-harness-docs.mjs` for required documents and references.
The native TypeScript 7 compiler provides `tsc`. ESLint uses the TypeScript 6
API under the `typescript` package name.

### Unit and browser tests

`pnpm test` runs [Vitest](../vitest.config.ts) in Node and Chromium with 100%
per-file coverage. Name test files `*.node.test.ts` or `*.browser.test.ts`. Use
`.tsx` for JSX. Keep `// arrange`, `// act` and `// assert` in that order.
For browser tests, use `render` from `vitest-browser-react` and locator assertions.

Vitest shuffles files and tests. To reproduce an ordering failure, set
`VITEST_SEQUENCE_SEED` to the printed seed and rerun `pnpm test`.

### Electron tests

`pnpm run test:e2e` builds the app and installs Electron before the first test.
The [harness](../e2e/hud/harness.ts) launches `out/main/index.js` with a
temporary profile and the [fake Live server](../e2e/fake-ableton-live/server.ts).
Keep [Playwright](../playwright.electron.config.ts) serial with one worker and
traces retained on failure.

On macOS, a helper process can keep Playwright’s pipes open after Electron
exits. If shutdown takes more than five seconds, the harness stops the test
app’s process group and waits for Playwright to finish before removing the
profile. The test that cancels quit deliberately exercises this fallback.

A passing run verifies the simulated transport.
Only a session with the [Max device](../README.md#2-install-the-ableton-bridge)
can verify the connection to Live itself.

## CI and evidence

[CI](../.github/workflows/ci.yml) uses [shared setup](../.github/actions/setup-ci/action.yml)
and runs lint, tests, Electron tests and packaging on Intel Macs running
macOS 15 and on Windows for pull requests, pushes to `main` and `v*` tags.
Each platform runs all four checks on one runner to avoid waiting for a
separate Mac for each check. CI lint sets `SKIP=test-suite` because the next
step runs coverage. The macOS build includes both Intel and Apple Silicon.
The reusable
[debug action](../.github/actions/debug-tmate/action.yml) is available for
manual dispatches and defaults to actor-only access.

- **UI changes** — Inspect the affected states on both platforms in
  `playwright-artifacts-macos` and `playwright-artifacts-windows`. The smoke
  suite captures playing, stopped, disconnected, remaining and compact.
  Check the job log for capture fallbacks. A renderer screenshot shows HUD
  content but omits the native window frame. Attach a screenshot or recording
  to the PR.
- **Published report** — Successful Electron tests produce `playwright-blob-report-*`.
  On `main`, CI [stages](../scripts/stage-playwright-blob-reports.sh) and
  merges both platforms' reports for [GitHub Pages](https://robhanlon22.github.io/ableton-hud/).
  To refresh the README, use the [screenshot skill](../.agents/skills/refresh-readme-screenshots/SKILL.md).
- **Releases** — Only `v*` tags stage the [macOS zip](../scripts/package-release-macos.sh)
  and [Windows installer](../scripts/package-release-windows.ps1) with checksums.
  After the checks pass on both platforms, the Ubuntu release job publishes the same run's
  `release-assets-macos` and `release-assets-windows` as an immutable release.
