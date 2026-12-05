# OpenCode Viz Like Codex

Small explanatory diagrams in OpenCode: editable HTML → local headless Chromium
→ PNG → the existing image tray. No new OpenCode plugin, server, desktop browser,
or CDN. The portable skill is named **`visualize`**.

## Install

Requires Node >=22 and npm. Tested on Node 24/macOS; Linux needs Chromium's system
libraries and a working sandbox. Windows is not supported by the process-group
deadline implementation.

From an extracted portable `visualize/` directory, run **one command**:

```sh
node visualize/scripts/install.mjs
```

It verifies the package, copies it to
`${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/`, and installs
the runtime. From this source checkout, create the portable package first with
`node scripts/package.mjs`, then run `node dist/visualize/scripts/install.mjs`.
No development `npm install` is needed to build or install it. An existing
installation is replaced only if its packaged files are unmodified; the old
copy is retained as a backup. A failed dependency setup does not replace it.
OpenCode discovers the installed skill without a restart.

To try the renderer after installation:

```sh
node "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/scripts/render.mjs" - <<'HTML'
<div id="hello">Hello, diagram.</div>
HTML
```

The renderer manages source/output directories and returns their absolute paths.
Setup downloads locked Playwright
1.65.2 and its Chromium headless shell, not an installed Chrome/Brave. It installs
npm dependencies under
`${XDG_CACHE_HOME:-$HOME/.cache}/opencode-visualize/runtime/<lock-hash>/`, outside
the skill and checkout. Browsers use Playwright's normal OS cache. Setup is
explicit and repeatable; rendering never installs or downloads anything.

On Linux, setup prints the exact `node "<cached-playwright>/cli.js" install-deps
chromium` command if system libraries need installing. Run it with the privileges
your machine requires; setup does not invoke sudo. Sandbox failures are surfaced,
not bypassed. Offline machines need both the locked runtime cache and the matching
Playwright browser cache provisioned beforehand.

## Install through loadouts

The source checkout stays independent. `node scripts/package.mjs` produces a portable
`dist/visualize/`; copy that directory rather than symlinking it back here.
The one-command installer targets OpenCode's skill directory, **not** loadouts.
For loadouts, copy `dist/visualize/` into your loadout's skills directory,
register that skill for OpenCode in the loadout, and sync. Run
`node ~/.config/opencode/skills/visualize/scripts/setup.mjs` once per machine
after syncing. Do not run the standalone installer on a loadouts-managed skill;
it will refuse that directory if the loadout rewrites its frontmatter.

For this dotfiles layout, register it in `~/dotfiles/loadout/loadouts/base.yaml`:

```yaml
include:
  # existing entries...
  - path: skills/visualize
    tools: [opencode]
```

Preview, sync, and inspect changes:

```sh
loadouts sync --global --dry-run
loadouts sync --global
git -C ~/dotfiles status --short
```

Confirm `visualize` is advertised in OpenCode. The source checkout is not
needed afterward. Do not commit installed dependencies or browser caches to
dotfiles.

The existing **image-tray** plugin is a separate prerequisite for `show_images`
and `/images`. This extension does not bundle or install it. Without it the agent
can render a PNG and provide its absolute path, but cannot claim tray delivery.

## Authoring and capture

See [`SKILL.md`](skill/visualize/SKILL.md) and
[design guidance](skill/visualize/references/design.md). Author a fragment, not a
full document. The shell supplies light/dark tokens, typography and padding.
Use authored SVG/CSS; optional inline JavaScript can use local browser APIs.
For async drawing, assign `window.__vizReady` synchronously to a Promise.

Pipe the fragment to `render.mjs -` (or use a quoted heredoc as above) to retain
the HTML and create a uniquely named PNG automatically. The renderer uses
`${XDG_DATA_HOME:-$HOME/.local/share}/opencode-visualize/<OPENCODE_SESSION_ID>/`,
falling back to `standalone` outside a session. No session lookup or directory
creation is needed from the agent. JSON includes `input` and `output` paths.
For revisions, edit the returned HTML file and run `render.mjs INPUT.html`;
each invocation chooses a fresh PNG filename.

Explicit `render.mjs INPUT.html OUTPUT.png` remains available; in that mode,
create the output's parent directory first.

The renderer accepts widths 320–1024 (default 736), captures at 2×, and defaults to
dark. Light is explicit; the TUI theme is not detected. Output JSON contains the
absolute source/PNG paths, pixel width/height, and byte length. Output is limited to 5 MiB,
16 million pixels, and 8192px per side. Fragments are limited to 1 MiB.

It rejects external resources, runtime/console errors, empty content, horizontal
overflow, unstable geometry, and readiness over five seconds. A separate
supervisor imposes a 20-second render deadline and kills the browser process
group if scripts hang. PNGs are staged beside the destination and renamed only
on success; failure preserves previous output. The agent presents successful
captures directly without reading their pixels unless the user requests
inspection. Geometry checks do not catch every clipped SVG label or overlap;
visual review is left to the user by default.

The iframe sandbox, offline CSP, request blocking, fresh profile, and Chromium
sandbox are defenses for generated diagrams, **not a hostile-code execution
service**. Do not run untrusted arbitrary markup as a security-sensitive task.
Avoid network, local-file subresources, nested frames, host APIs, hover-only
content, and controls: delivery is a static image.

Sources/results normally live under
`${XDG_DATA_HOME:-$HOME/.local/share}/opencode-visualize/<OPENCODE_SESSION_ID>/`.
Outside OpenCode, choose an explicit task-owned directory. Retain HTML for edits;
render revisions to new PNG names automatically. There is no automatic cleanup. Tray snapshots
persist separately in transcript metadata; presenting an image returns a
text-only acknowledgement, while explicitly reading it sends pixels to the model.

## Verification

```sh
npm test
npm run package
```

The integration suite runs public setup/render commands from an unrelated
working directory against a portable copy. It uses a fresh dependency cache,
reruns setup, checks both widths/themes, exercises failure preservation and
deadlines, and confirms no writes to the portable package. The browser download
uses the normal cache; network access is needed for the first setup.
It prints retained PNG paths for visual inspection.

An optional tray contract check takes an **importable existing tray module** and
an actual rendered PNG:

```sh
node test/tray-contract.mjs /absolute/importable/image-tray/index.js /absolute/diagram.png
```

That harness stubs permissions and is not a live TUI test. Final host smoke:
load `visualize` in an OpenCode session with the tray installed; create/present a
diagram, open `/images`, request a revision, and confirm both snapshots remain.
Installation/discovery and live TUI checks are intentionally separate from CLI
tests; this repository does not rewrite user config to make them pass.

See [verification status](VERIFICATION.md) and [provenance](PROVENANCE.md).
