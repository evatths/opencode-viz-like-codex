# Verification — 2026-12-04

Goal: a portable OpenCode diagram skill, rendering locally and delivering through
the existing image tray without changing live configuration.

Environment: macOS x64, Node 24.22.3, Playwright 1.65.2, Chromium headless shell
revision 1255. The repository was initialized locally; no remote, publication,
or commit was created.

## Verified

- `npm ci --ignore-scripts`: clean locked development install.
- Public CLI tested from an unrelated working directory using a portable copy,
  with a fresh isolated npm runtime cache. Setup and repeated setup leave every
  packaged file byte-identical.
- Four captures cover widths 736/360 and dark/light. Desktop PNG is 1472×410;
  mobile PNG is 720×970. Desktop/dark and mobile/light visually inspected:
  readable labels, correct stacking, no clipping.
- Actual captures passed the unchanged image-tray package's public
  registration/execution contract. Desktop/dark: 32,472 bytes; mobile/light:
  33,548 bytes. Metadata snapshots are byte-exact and model-facing responses
  text-only. The harness stubs host permissions; SDK dependency stayed outside
  the portable runtime.
- The README's copy/refresh procedure was executed with an isolated fake home:
  first install and refresh passed; a locally modified destination was refused.
  The real dotfiles were not changed.

The integration suite also covers offline-resource rejection, broken JS,
overflow/oversize, empty/large sources, readiness timeout, infinite scripts,
missing dependencies/browser, invalid flags, preservation of previous output,
staging cleanup, and leaked browser processes.

## Initial full-suite status

Before the streamlined-workflow update, there was no single clean `npm test`
run. In the first run all four visual
variants passed; an infinite-script assertion incorrectly required the outer
deadline when Playwright stopped it earlier. The assertion was corrected and a
delayed infinite loop added to exercise the actual outer watchdog.

In the second run every failure/cleanup case passed, including the 20-second
watchdog and browser-process leak check. Three visual variants passed; the fourth
(360px/light) hit the render deadline. The machine then reported load averages
118.23/85.13/49.30 with many active compiler processes. That is evidence of heavy
contention, not proof of a renderer defect or a successful full-suite run.
The production deadline was not relaxed. The later clean run is recorded below.

## Pending host checks

- Human `/images` viewing and conversational revision: still manual; opening a
  tray image has not been observed by the agent.
- Clean Linux setup/render: Docker's daemon is not running. Linux system-library
  and sandbox instructions are documented but not verified here.
- Portable rendering is exercised outside the source tree and imports only
  copied scripts/styles plus its exact runtime cache. The test does not enforce
  filesystem isolation from the entire source checkout.

## Live installation — 2026-12-04

At the user's request, copied the package to dotfiles' `loadout/skills/visualize`,
registered it for OpenCode in `base`, and synced active global loadouts. The user
also approved installing the already-pending Trail package during that sync.
Ran setup from the rendered skill path successfully.

On OpenCode 2.4.4, the current session discovered and loaded `visualize`.
The live plugin inventory reported `image-tray.server` active with server/TUI
features. Rendered desktop/dark and mobile/light PNGs through the installed
renderer, then called the actual `show_images` tool with both: presentation
succeeded with text-only acknowledgements. This supersedes the earlier
unavailable-plugin limitation; it does not prove a human opened `/images`.

## One-command install — 2026-12-04

`scripts/install.mjs` verifies the portable package, copies it to
`${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/`, and runs
dependency setup before activation; a failed setup leaves an existing
installation untouched. An existing installation is replaced only when its
packaged files are unmodified, with the old copy retained as a backup.
A missing runtime now prints the one-line setup command and names the
dependencies (pinned Playwright 1.65.2 + Chromium headless shell). Rendering
still never downloads anything.

`npm test` passed all 8 tests, including a new installer test covering clean
install, idempotent rerun, and refusal of a locally modified destination
(with the destination left intact). Refreshed the dotfiles loadout package
via verified manifest copy with backup and ran `loadouts sync --global`;
live files match and setup reuses the unchanged runtime cache.

## Streamlined workflow — 2026-12-04

Added bounded stdin input, automatic session-scoped storage, unique output names,
and returned source/output paths. Explicit file arguments remain supported.
The skill now presents successful captures without reading pixels unless the
user requests inspection; the design reference is optional for simple diagrams.
New public-CLI integration coverage checks retained stdin source, automatic
revision paths, earlier-output preservation, standalone storage, input limits,
and invalid session paths.

`npm test` passed all 7 tests in 51 seconds, including all four theme/width
captures, the automatic-path workflow, failure preservation, deadlines, and
browser-process cleanup. The 20-second per-render deadline remains unchanged.
Refreshed the dotfiles package using the verified copy procedure and synced
loadouts (3 updates). An installed-renderer stdin smoke test produced a
1472×504 PNG and presented it through `show_images` without reading its pixels.
