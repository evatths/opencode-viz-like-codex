#!/usr/bin/env bash
# One-command installer for the OpenCode `visualize` skill.
# Usage: curl -fsSL https://raw.githubusercontent.com/evatths/opencode-viz-like-codex/main/install.sh | bash
set -o pipefail

repo="evatths/opencode-viz-like-codex"
ref="main"

fail() { echo "install.sh: $*" >&2; exit 1; }

command -v curl >/dev/null 2>&1 || fail "curl is required"
command -v tar >/dev/null 2>&1 || fail "tar is required"
command -v node >/dev/null 2>&1 || fail "node >=22 is required: https://nodejs.org"
command -v npm >/dev/null 2>&1 || fail "npm is required (ships with Node)"

node_major="$(node -p 'process.versions.node.split(".")[0]')"
[[ "$node_major" =~ ^[0-9]+$ ]] || fail "cannot determine node version"
(( node_major >= 22 )) || fail "node >=22 required, found $(node --version)"

tmp="$(mktemp -d)" || fail "cannot create temp directory"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading $repo@$ref..."
curl -fsSL "https://codeload.github.com/$repo/tar.gz/refs/heads/$ref" | tar xz -C "$tmp" \
  || fail "download failed; check network access to github.com"

src="$tmp/${repo##*/}-$ref"
[[ -d "$src" ]] || fail "unexpected archive layout"

node "$src/scripts/package.mjs" || fail "packaging failed"
node "$src/dist/visualize/scripts/install.mjs" || fail "installation failed"
