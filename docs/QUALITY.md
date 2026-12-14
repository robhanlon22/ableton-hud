# Quality Gates

Use this file as the source of truth for validation routing and reporting.

## Gate Selection

### Shared rule

- The pre-commit gate must pass for these changes.
- If you are committing immediately, a successful `git commit` hook run counts.
- Otherwise run `pre-commit run --all-files`.

### Docs or harness changes

- CI lint runs the same command with `SKIP=test-suite` because `pnpm test`
  already has a dedicated CI job.

### Electron runtime, preload, renderer bridge, or e2e harness changes

- Run `pnpm test` or `pnpm run test:e2e` locally when you need faster feedback
  than waiting for CI.
- `pnpm test` shuffles file order and intra-file test order; rerun with
  `VITEST_SEQUENCE_SEED=<seed> pnpm test` to reproduce an order-dependent
  failure from a prior run.

### Release-surface changes

- Then run the explicit release validation you need, such as `pnpm run dist:mac`.

### Pre-commit breakdown

- `pre-commit run --all-files`
  - `node ./scripts/validate-harness-docs.mjs`
  - `pnpm exec prettier --write --ignore-unknown`
  - `pnpm run lint:fix`
  - `pnpm run typecheck`
- `pnpm test`
  - runs Vitest with shuffled file and test order
  - replay a specific order with `VITEST_SEQUENCE_SEED=<seed> pnpm test`

`pnpm run typecheck` uses the native TypeScript 7 compiler (`tsc` from the `typescript7` alias).
The `typescript` dependency aliases `@typescript/typescript6` so ESLint and
other tools retain the TypeScript 6 compiler API, following TypeScript's
[documented compatibility setup](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6-0).

### Manual lint commands

- `pnpm run lint`
  - zero-warning strict lint gate for local verification and CI parity
  - includes authored JSDoc coverage for class declarations and expressions,
    function declarations and expressions, method definitions, arrow
    functions, TypeScript interfaces and their members/signatures, and
    TypeScript type declarations
  - rejects `Reflect`; use explicit property access, direct assignment, or a
    typed adapter instead
- `pnpm run lint:fix`
  - autofix-first entry point used by pre-commit before typecheck and tests
  - start here, then fix any remaining authored-doc failures by hand
- `pnpm test`
  - coverage gate with randomized order and a logged shuffle seed

### CI jobs

- `ci.yml`
  - runs on pull requests, `main`, and `v*` tags
  - uses the shared [setup-ci](/Users/rob/Developer/aosc/.github/actions/setup-ci/action.yml)
    composite action for repeated dependency bootstrap
- `Lint`
  - runs `pre-commit run --all-files` with `SKIP=test-suite`
  - runs on `windows-latest` and `macos-latest`
- `Test`
  - runs `pnpm test` on `windows-latest` and `macos-latest`
- `E2E`
  - runs `pnpm run test:e2e` on `windows-latest` and `macos-latest`
  - installs the Electron binary before Playwright starts its per-test timeout
  - captures HUD screenshots on CI and uploads `test-results/playwright`
    as a workflow artifact on every run
  - on Windows CI, uses a native screen-region capture helper and forces the
    app into dark appearance so smoke artifacts can include dark HUD window
    chrome
  - on macOS CI, grants Screen Recording to the screenshot tools before the
    Playwright run and forces the app into dark appearance so smoke artifacts
    can include dark native window chrome
  - those artifacts include stable smoke renders for the known HUD states:
    playing, stopped, disconnected, remaining, and compact
  - uploads Windows/macOS Playwright blob reports on successful runs
  - keeps Windows/macOS runs visibly disambiguated in the merged report
- `Runner SSH Debugging`
  - reusable detached SSH debug step lives at
    [.github/actions/debug-tmate/action.yml](/Users/rob/Developer/aosc/.github/actions/debug-tmate/action.yml)
  - insert it into any job only when needed, for example:
    ```yaml
    - name: Debug runner with tmate
      if: ${{ github.event_name == 'workflow_dispatch' }}
      uses: ./.github/actions/debug-tmate
      timeout-minutes: 30
    ```
  - the action defaults to detached mode and actor-limited access; callers can
    override those via `with:`
- `Build`
  - runs release validation builds on `windows-latest` and `macos-latest`
  - runs on pull requests, `main`, and `v*` tags
  - on `v*` tags, stages the macOS release zip and Windows installer, plus
    checksums, as same-run workflow artifacts
  - tagged release archives are assembled by
    [package-release-macos.sh](/Users/rob/Developer/aosc/scripts/package-release-macos.sh)
    and
    [package-release-windows.ps1](/Users/rob/Developer/aosc/scripts/package-release-windows.ps1)
- `Build Playwright Report`
  - runs only on successful `push` to `main`
  - stages downloaded blob archives with
    [stage-playwright-blob-reports.sh](/Users/rob/Developer/aosc/scripts/stage-playwright-blob-reports.sh)
  - merges the Windows/macOS Playwright blob reports into one HTML report
- `Deploy GitHub Pages`
  - runs only on successful `push` to `main`
  - publishes the merged Playwright report to the repo GitHub Pages site
- `Release`
  - runs only on `v*` tags
  - waits for successful `Lint`, `Test`, `E2E`, and `Build` jobs
  - downloads the staged macOS and Windows release artifacts from `Build`
  - creates the immutable GitHub Release from those same-run artifacts

## Evidence Expectations

- Report exact commands run.
- State what passed, what failed, and what was intentionally not run.
- For visible UI changes, include screenshot or GIF evidence.
- For Electron end-to-end coverage, keep the fake Ableton websocket server as
  the transport source.
- When CI E2E coverage is relevant, check the uploaded screenshot and
  Playwright report artifacts for visual confirmation of the Windows/macOS
  runs, including the stable smoke renders for the known HUD states.

## Harness Docs

- The agent-facing contract spans `AGENTS.md`, `README.md`, `ARCHITECTURE.md`,
  `docs/QUALITY.md`, and `docs/product-specs/*`.
- When this contract changes, update the relevant docs in the same patch and
  make sure the pre-commit gate passes. If you are committing immediately, a
  successful `git commit` hook run counts; otherwise run
  `pre-commit run --all-files` manually.
