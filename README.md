# OpenCode Viz Like Codex

A portable OpenCode skill named **`visualize`** for compact explanatory diagrams
in conversation: editable HTML → local headless Chromium → PNG → the existing
image tray. It adds no OpenCode plugin, server, desktop browser, or CDN.

## Install

Requires **Node >=22 and npm**. Tested on macOS Intel x64 with Node 24.
Linux needs Chromium system libraries and a working sandbox; clean Linux
setup/render is not yet verified. Windows is unsupported because the render
deadline relies on Unix process groups.

### One command

```sh
curl -fsSL https://raw.githubusercontent.com/evatths/opencode-viz-like-codex/main/install.sh | bash
```

Downloads the latest `main`, builds the portable package, installs the skill
to `${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/`, and runs
dependency setup as part of activation.

### From a portable copy

From the directory containing an extracted `visualize/` package:

```sh
node visualize/scripts/install.mjs
```

The installer verifies the package manifest and file hashes, copies the skill to
`${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/`, and runs dependency
setup before activating it. Failed setup leaves an existing installation
untouched. It refuses locally modified installations rather than overwriting
them, and retains the previous copy as a backup when replacing an unmodified one.

### From a git clone

Run from the repository root; `dist/` is generated, not committed:

```sh
node scripts/package.mjs && node dist/visualize/scripts/install.mjs
```

No development `npm install` is needed to build or install.

### Through loadouts

If the loadouts config manager owns your OpenCode skills:

1. Run `node scripts/package.mjs`.
2. Copy `dist/visualize/` into your loadout's skills directory; do not symlink it
   back to the checkout.
3. Register the skill for OpenCode in that loadout and sync.
4. Run setup once per machine from the rendered skill path:

```sh
node "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/scripts/setup.mjs"
```

The standalone installer is **not for loadouts-managed copies**: it refuses a
directory whose frontmatter the loadout rewrote. The source checkout is not
needed after installation; keep dependencies and browser caches out of dotfiles.

### Runtime and image tray

Setup installs pinned **Playwright 1.65.2** and its Chromium headless shell, not
an installed Chrome or Brave. Dependencies live outside the skill tree:

```text
${XDG_CACHE_HOME:-$HOME/.cache}/opencode-visualize/runtime/<lock-hash>/
```

Browsers use Playwright's normal OS cache. Setup is explicit and repeatable;
rerun the `setup.mjs` command above when needed. **Rendering never installs or
downloads anything.** Offline machines need both the locked runtime cache and
the matching browser cache provisioned beforehand.

Setup prints the exact `install-deps chromium` command for Linux system
libraries. Run it with the privileges your machine requires; setup never invokes
sudo. Sandbox failures are surfaced, not bypassed.

The **image-tray plugin is a separate prerequisite** for `show_images` and
`/images`; this package does not install it. Without it, the agent can still
render a PNG and give you its path, but cannot deliver it to the tray.

## Usage

In an OpenCode session where `visualize` is available, ask for a diagram:

> Use visualize to show how this request moves through the API, queue, and worker.

The agent writes an HTML fragment, renders it locally, and presents the PNG with
`show_images`. Open `/images` to view tray snapshots. For a revision, the agent
edits the retained HTML and renders a new PNG; earlier tray snapshots remain
unchanged. Successful captures are presented without loading their pixels into
the model unless you request inspection.

To try the renderer directly after installation:

```sh
node "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills/visualize/scripts/render.mjs" - <<'HTML'
<div id="hello">Hello, diagram.</div>
HTML
```

It returns JSON with absolute `input` and `output` paths, pixel `width` and
`height`, and `bytes`. Edit the returned HTML file and pass its path to
`render.mjs` to produce a fresh PNG automatically.

## How rendering works

### Source, output, and styling

The CLI accepts stdin (`-`) or file paths:

```text
render.mjs INPUT.html|- [OUTPUT.png] [--width 736] [--theme dark|light]
```

With stdin, it retains the HTML and creates a uniquely named PNG. With an input
file and no output argument, it keeps that source and chooses a fresh PNG path.
Managed files live under:

```text
${XDG_DATA_HOME:-$HOME/.local/share}/opencode-visualize/<OPENCODE_SESSION_ID>/
```

Outside a session, the directory name is `standalone`. Managed directories are
created automatically. With an explicit output path, create its parent directory
first. There is no automatic cleanup; retain the HTML for later edits.

Write a fragment, not a full document. The renderer supplies typography, padding,
and theme variables; use inline SVG/CSS and optional local JavaScript. Widths
range from **320–1024 CSS pixels** (default **736**), captured at **2×**.
Dark is the default; light requires `--theme light`. The TUI theme is not detected.
For asynchronous drawing, assign `window.__vizReady` synchronously to a Promise.
See the [skill instructions](skill/visualize/SKILL.md) and
[design reference](skill/visualize/references/design.md).

### Limits and failure behavior

- HTML fragment: at most **1 MiB**.
- PNG: at most **5 MiB**, **16 million pixels**, and **8192 pixels per side**.
- External resources, including network and local-file subresources, are rejected.
- Runtime/console errors, empty content, horizontal overflow, unstable geometry,
  and readiness stalls fail the render. Readiness has a five-second limit.
- A separate **20-second supervisor** kills the browser process group on hangs.
- PNGs are staged and renamed only on success; failed renders preserve previous
  output.

Geometry checks do not catch every clipped SVG label or overlap. Visual review
remains necessary when correctness of the layout matters. Delivery is a static
image: avoid controls, hover-only content, nested frames, and host APIs.

The iframe sandbox, offline CSP, request blocking, fresh profile, and Chromium
sandbox are defenses for generated diagrams, **not a hostile-code execution
service**. Do not use the renderer to execute arbitrary untrusted markup as a
security-sensitive task.

## Development and verification

Build the portable package and run the integration suite from the repository root:

```sh
node scripts/package.mjs
npm test
```

The eight integration tests exercise public commands from an unrelated working
directory against a portable copy. They cover setup and repeated setup,
themes/widths, retained sources and revisions, installer behavior, failure
preservation, deadlines, and browser-process cleanup. Tests use a fresh runtime
dependency cache and the normal browser cache; first setup needs network access.

An optional tray contract check takes an importable image-tray module and an
actual rendered PNG:

```sh
node test/tray-contract.mjs /absolute/importable/image-tray/index.js /absolute/diagram.png
```

This harness stubs host permissions; it is not a live TUI test. macOS CLI,
installation, discovery, and live `show_images` delivery have been verified.
Human `/images` viewing and conversational revision remain manual checks;
Linux setup/render remains unverified.

See [VERIFICATION.md](VERIFICATION.md) for recorded results and history, and
[PROVENANCE.md](PROVENANCE.md) for provenance.
