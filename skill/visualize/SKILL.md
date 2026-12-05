---
name: visualize
description: Create compact explanatory diagrams as locally rendered PNGs for the OpenCode image tray. Use for diagram requests or explanations where a visual materially helps, not standalone reports or websites.
---
# Visualize

Make a diagram that answers the user's question, then present it in conversation.
Use editable HTML with SVG/CSS and optional inline JavaScript; the renderer supplies
offline styles and captures the result using headless Chromium.

## Compose

Check whether `show_images` is available. If absent, explain that the existing
image-tray plugin is needed for tray delivery; you can still provide a PNG path.
Do not install or configure plugins on the user's behalf.

Choose the smallest visual that makes the relationship clear. Keep essential
labels visible, without hover, animation, or fake controls. Consult the
[design reference](references/design.md) when you need styling or layout details.
Standalone reports belong to `svg-data-report` when available.

Write an HTML fragment with a unique root ID, not a full document. Scope styles
to that ID. Use responsive layouts and theme variables such as `--foreground`,
`--muted`, `--border`, and `--series-1` through `--series-6`.

## Render

Resolve `<skill-dir>` from this skill's base directory, not the current project.

```sh
node "<skill-dir>/scripts/render.mjs" - <<'HTML'
<div id="my-diagram">Your diagram's HTML/SVG/CSS</div>
HTML
```

The command saves editable HTML and a uniquely named PNG, creates directories,
and returns JSON with `input` and `output` paths. Use those returned paths;
do not look up session IDs or manage storage directories. Files are retained,
not automatically cleaned up. Explicit input/output paths remain available.

If rendering reports missing dependencies, explain that setup installs
Playwright 1.65.2 and the Chromium headless shell, and offer the one-line
`node "<skill-dir>/scripts/setup.mjs"` command. Do not download dependencies
as part of rendering.
Use `light` when requested; dark is the default, not detected from the TUI.
Inline local drawing may set `window.__vizReady` to a Promise; it has five
seconds to resolve. No network or local-file subresources are supported.

Present successful renders directly. Do not read generated images or otherwise
load their pixels into context unless the user asks for inspection. Automated
checks catch rendering errors and overflow, not every visual mistake.
On failure, do not present an earlier output as a new successful capture.

## Present and revise

Call `show_images` with the absolute PNG path and a concise caption:
`{"images":[{"path":"/absolute/diagram.png","caption":"Diagram summary"}]}`.
Explain the main insight briefly in conversation. If the tool is absent, give
the PNG path without claiming tray presentation.

For follow-ups, edit the returned `input` file and run `render.mjs INPUT.html`
without an output argument to generate a new PNG automatically.
Tray snapshots are immutable; the HTML remains the editable source.
