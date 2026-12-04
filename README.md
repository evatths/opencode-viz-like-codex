# OpenCode Viz Like Codex

Small explanatory diagrams in OpenCode: editable HTML → local headless Chromium
→ PNG → the existing image tray. No new OpenCode plugin, server, desktop browser,
or CDN. The portable skill is named **`visualize`**.

## Build and try

Requires Node >=22 and npm. Tested on Node 24/macOS; Linux needs Chromium's system
libraries and a working sandbox. Windows is not supported by the process-group
deadline implementation.

```sh
npm ci --ignore-scripts
npm run package
node dist/visualize/scripts/setup.mjs
node dist/visualize/scripts/render.mjs - <<'HTML'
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

The source checkout stays independent. `npm run package` produces a portable
`dist/visualize/`; copy that directory rather than symlinking it back here.
No live configuration is changed by building, setup, or tests.

The following copy/refresh command, run from this repo, verifies the new package
and refuses an unmarked, modified, symlinked, or unexpected existing destination.
It replaces only files recorded by this package. Back up local customizations
instead of forcing a refresh over them.

```sh
node --input-type=module <<'JS'
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
const source = path.resolve("dist/visualize");
const target = path.join(os.homedir(), "dotfiles/loadout/skills/visualize");
async function verify(dir) {
  if ((await fs.lstat(dir)).isSymbolicLink()) throw Error(`Symlink: ${dir}`);
  const marker = path.join(dir, "package-manifest.json");
  if (!(await fs.lstat(marker)).isFile()) throw Error("Manifest must be a regular file");
  const manifest = JSON.parse(await fs.readFile(marker, "utf8"));
  if (manifest.schema !== 1 || manifest.name !== "opencode-visualize") throw Error("Not a visualize package");
  const expected = new Set([...Object.keys(manifest.files), "package-manifest.json"]);
  async function walk(base, prefix = "") {
    for (const entry of await fs.readdir(base, { withFileTypes: true })) {
      const name = prefix + entry.name, file = path.join(base, entry.name);
      if (entry.isDirectory()) await walk(file, name + "/");
      else {
        if (!entry.isFile() || !expected.delete(name)) throw Error(`Unexpected file: ${file}`);
        if (name !== "package-manifest.json") {
          const hash = createHash("sha256").update(await fs.readFile(file)).digest("hex");
          if (hash !== manifest.files[name]) throw Error(`Modified file: ${file}`);
        }
      }
    }
  }
  await walk(dir);
  if (expected.size) throw Error("Incomplete package");
}
await verify(source);
const exists = await fs.lstat(target).catch(e => { if (e.code !== "ENOENT") throw e; });
if (exists) await verify(target);
const staging = target + ".incoming";
await fs.mkdir(staging); // refuse an existing staging directory
await fs.cp(source, staging, { recursive: true, errorOnExist: true });
await verify(staging);
if (exists) await fs.rename(target, path.join(path.dirname(target), ".visualize-previous-" + Date.now()));
await fs.rename(staging, target);
console.log(`Installed ${target}; retain/remove any .visualize-previous-* backup yourself.`);
JS
```

Register it in `~/dotfiles/loadout/loadouts/base.yaml`:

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

Confirm `visualize` is advertised in OpenCode and its references/scripts are
available, then run setup using the **rendered skill's** path once on each
machine. The source checkout is not needed afterward. Do not commit installed
dependencies or browser caches to dotfiles.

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
