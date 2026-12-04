# Diagram design

Lead with the relationship the user needs to understand: sequence, containment,
comparison, or dependencies. Prefer a small number of directly labeled elements
over a miniature dashboard. Keep paragraphs in the conversation, not in boxes.

Use a transparent root container with a unique ID; scope authored styles to it.
The shell supplies 24px padding and an opaque background. Prefer natural content
height; viewport-height units can destabilize capture when the frame resizes.
Use grid/flex layouts that stack around 480px. Test at 360px for mobile viewing.

## Supported styles

CSS variables: `--background`, `--foreground`, `--muted`, `--border`, and
`--series-1` through `--series-6`. All adapt to light/dark. Assign series colors
consistently to meanings, and distinguish those meanings with labels or shapes
as well. Avoid hard-coded white/black fills.

Helpers: `.stack` (grid, 16px gap), `.row` (wrapping flex, 16px gap),
`.muted`, and `.small` (14px). Base text is 16px system sans-serif.
There is no Tailwind, Lucide, chart library, or Codex utility runtime.
Use inline SVG paths or simple shapes instead of external icons.

## SVG and local drawing

Give SVG a content-sized `viewBox`, a responsive width, and enough margins for
arrowheads and labels. Supply `role="img"` and an accessible title/description.
Use SVG text for short labels; HTML handles wrapped explanations better.
Avoid shrinking a desktop-sized SVG until its labels become unreadable.

Keep text inside viewBox boundaries. Inspect the PNG: the renderer checks
horizontal overflow, not every label overlap or clipped SVG child.
Use clear arrow direction, generous spacing, and visible endpoints. Prefer
straight or orthogonal connectors over tangled curves.

Optional inline scripts can draw to SVG/canvas using browser APIs. Set
`window.__vizReady` synchronously to a Promise if drawing needs asynchronous work.
Fonts and two animation frames are awaited automatically. Rendering is static:
all necessary information must be visible without clicking or hovering.

External requests and local file references fail. Embed needed assets as data
URLs; keep the whole fragment under 1 MiB. Avoid full-document tags, viewport
navigation, nested frames, controls, and host APIs such as `window.openai`.
The sandbox and CSP are defenses for generated content, not a security boundary
for executing arbitrary hostile code.
