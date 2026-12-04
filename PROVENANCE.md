# Provenance

This is an independent OpenCode adaptation inspired by the lightweight diagram
workflow in a public mirror of Codex's `visualize` skill:
https://github.com/asgeirtj/system_prompts_leaks/tree/main/OpenAI/Codex/plugins/visualize/skills/visualize

Previously inspected SKILL.md blob: `f18fe822ebc78e3c2625cec78a8cdaf4f474f6c3`.
The mirror is not authoritative evidence of OpenAI redistribution permission.
The guidance here is expressed in our own words; no mirrored runtime or asset is
bundled. The renderer and stylesheet are independently implemented.

Codex host APIs, Tweak, implicit icon libraries, interactive controls, and inline
host directives are deliberately omitted. The mirror lacked its referenced
`scripts/render.py`; this package does not reproduce that renderer.

Playwright 1.65.2 is an external Apache-2.0 dependency; its Chromium downloads
carry their own third-party licenses. They are installed separately, not
redistributed inside the portable skill.
