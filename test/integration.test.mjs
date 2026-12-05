import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, cp, readdir } from "node:fs/promises";
import { spawn, execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const scratchRoot = process.env.TMPDIR || "/tmp/opencode";
await mkdir(scratchRoot, { recursive: true });
const scratch = await mkdtemp(path.join(scratchRoot, "visualize-test-"));
const portable = path.join(scratch, "portable");
const environment = { ...process.env, XDG_CACHE_HOME: path.join(scratch, "cache"),
  XDG_CONFIG_HOME: path.join(scratch, "config") };
function cli(script, args = [], env = environment, input = "") {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: scratch, env, stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", b => { stdout += b; });
    child.stderr.on("data", b => { stderr += b; });
    child.on("error", reject);
    child.on("exit", code => resolve({ code, stdout, stderr }));
    child.stdin.on("error", error => { if (error.code !== "EPIPE") reject(error); });
    child.stdin.end(input);
  });
}
function success(result) {
  assert.equal(result.code, 0, result.stderr || result.stdout);
  return result;
}
function browsers() {
  return execFileSync("ps", ["-axo", "pid=,stat=,command="]).toString().split("\n")
    .filter(line => /(?:chrome-headless-shell|headless_shell)/.test(line) && !/^\s*\d+\s+Z/.test(line))
    .map(line => line.trim().split(/\s+/)[0]);
}
async function tree(directory) {
  const files = {};
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) Object.assign(files, Object.fromEntries(Object.entries(await tree(path.join(directory, entry.name))).map(([k, v]) => [entry.name + "/" + k, v])));
    else files[entry.name] = createHash("sha256").update(await readFile(path.join(directory, entry.name))).digest("hex");
  }
  return files;
}
test("portable public CLI: setup, responsive capture, offline failures, deadlines", { timeout: 240_000 }, async t => {
  const priorBrowsers = new Set(browsers());
  success(await cli(path.join(root, "scripts/package.mjs")));
  await cp(path.join(root, "dist/visualize"), portable, { recursive: true });
  const before = await tree(portable);
  const render = path.join(portable, "scripts/render.mjs");
  const fixture = path.join(scratch, "flow.html");
  await cp(path.join(root, "test/fixtures/flow.html"), fixture);
  const output = path.join(scratch, "diagram.png");
  await t.test("missing dependency gives setup instruction", async () => {
    const result = await cli(render, [fixture, output]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Missing locked Playwright runtime/);
    assert.match(result.stderr, /Playwright 1\.65\.2 and its Chromium headless shell/);
    assert.match(result.stderr, new RegExp(`Run: node "${realpathSync(portable).replaceAll(".", "\\.")}/scripts/setup\\.mjs"`));
  });
  await t.test("one-command installer copies the portable skill and sets up runtime", async () => {
    const installed = path.join(environment.XDG_CONFIG_HOME, "opencode/skills/visualize");
    success(await cli(path.join(portable, "scripts/install.mjs")));
    assert.deepEqual(await tree(installed), before);
    success(await cli(path.join(portable, "scripts/install.mjs")));
    assert.deepEqual(await tree(installed), before);
    await writeFile(path.join(installed, "SKILL.md"), "local customization");
    const refusal = await cli(path.join(portable, "scripts/install.mjs"));
    assert.equal(refusal.code, 1);
    assert.match(refusal.stderr, /Modified file/);
    assert.equal(await readFile(path.join(installed, "SKILL.md"), "utf8"), "local customization");
  });
  await t.test("clean cache setup and rerun leave the package unchanged", async () => {
    success(await cli(path.join(portable, "scripts/setup.mjs")));
    success(await cli(path.join(portable, "scripts/setup.mjs")));
    assert.deepEqual(await tree(portable), before);
  });
  await t.test("four responsive/theme combinations produce valid tray-sized PNGs", async () => {
    for (const width of [736, 360]) for (const theme of ["dark", "light"]) {
      const target = path.join(scratch, `flow-${width}-${theme}.png`);
      const result = JSON.parse(success(await cli(render, [fixture, target, "--width", `${width}`, "--theme", theme])).stdout);
      const bytes = await readFile(target);
      assert.equal(result.output, target);
      assert.equal(result.width, width * 2);
      assert.equal(bytes.readUInt32BE(16), result.width);
      assert.equal(bytes.readUInt32BE(20), result.height);
      assert.equal(bytes.length, result.bytes);
      assert.ok(result.bytes <= 5 * 1024 * 1024 && result.width * result.height <= 16_000_000);
      if (width === 360) assert.ok(result.height > 800, "mobile diagram must stack");
    }
  });
  await t.test("stdin manages paths and file revisions keep earlier captures", async () => {
    const env = { ...environment, XDG_DATA_HOME: path.join(scratch, "data"), OPENCODE_SESSION_ID: "ses_test" };
    const html = '<div id="automatic">Automatic paths</div>';
    const first = JSON.parse(success(await cli(render, ["-"], env, html)).stdout);
    assert.equal(path.dirname(first.input), path.join(env.XDG_DATA_HOME, "opencode-visualize/ses_test"));
    assert.equal(await readFile(first.input, "utf8"), html);
    const previous = await readFile(first.output);
    const next = JSON.parse(success(await cli(render, [first.input], env)).stdout);
    assert.notEqual(next.output, first.output);
    assert.deepEqual(await readFile(first.output), previous);
    assert.equal((await readFile(next.output)).readUInt32BE(16), 1472);
    const standalone = { ...env, OPENCODE_SESSION_ID: "" };
    assert.match((await cli(render, ["-"], standalone, " ")).stderr, /Empty fragment/);
    assert.ok((await readdir(path.join(env.XDG_DATA_HOME, "opencode-visualize"))).includes("standalone"));
    assert.match((await cli(render, ["-"], env, "x".repeat(1024 * 1024 + 1))).stderr, /1 MiB/);
    assert.match((await cli(render, ["-"], { ...env, OPENCODE_SESSION_ID: "../escape" }, html)).stderr, /Invalid OPENCODE_SESSION_ID/);
  });
  await t.test("errors preserve previous output and clean staging files", async () => {
    const previous = Buffer.from("prior successful output");
    const negatives = [
      ["network", '<div>Network</div><script>fetch("https://example.com/probe").catch(()=>{})</script>', /Content Security Policy|connect-src|blocked/i],
      ["image", '<img src="https://example.com/probe.png"><div>Image</div>', /Content Security Policy|img-src|blocked/i],
      ["file", '<img src="file:///etc/passwd"><div>Local image</div>', /Content Security Policy|local resource|img-src|blocked/i],
      ["javascript", '<div>Broken</div><script>missingDiagramFunction()</script>', /missingDiagramFunction/],
      ["overflow", '<div style="width:2000px">Too wide</div>', /geometry/],
      ["oversize", '<div style="height:10000px">Too tall</div>', /geometry/],
      ["empty", " ", /Empty/],
      ["large-source", "x".repeat(1024 * 1024 + 1), /1 MiB/],
      ["readiness", '<div>Wait</div><script>window.__vizReady = new Promise(()=>{})</script>', /Readiness timed out/],
      ["infinite-script", '<div>Loop</div><script>while(true){}</script>', /Timeout|timed out/],
      ["blocked-readiness", '<div>Loop later</div><script>window.__vizReady = new Promise(()=>{}); setTimeout(()=>{while(true){}},1000)</script>', /timed out \(20s\)/],
    ];
    for (const [name, html, message] of negatives) {
      const input = path.join(scratch, `${name}.html`);
      await writeFile(input, html);
      await writeFile(output, previous);
      const start = Date.now();
      const result = await cli(render, [input, output]);
      assert.equal(result.code, 1, name);
      assert.match(result.stderr, message, name);
      assert.ok(Date.now() - start < 23_000, `${name}: hard deadline`);
      assert.deepEqual(await readFile(output), previous, name);
      assert.ok(!(await readdir(scratch)).some(name => name.endsWith(".tmp")));
    }
  });
  await t.test("missing browser is actionable; flags are validated", async () => {
    const result = await cli(render, [fixture, output], { ...environment, PLAYWRIGHT_BROWSERS_PATH: path.join(scratch, "no-browser") });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Run: node ".*setup.mjs"/);
    assert.match(result.stderr, /Playwright 1\.65\.2 and its Chromium headless shell/);
    assert.equal((await cli(render, [fixture, output, "--width", "0"])).code, 1);
    assert.equal((await cli(render, [fixture, output, "--theme", "purple"])).code, 1);
  });
  assert.deepEqual(await tree(portable), before);
  assert.deepEqual(browsers().filter(pid => !priorBrowsers.has(pid)), [], "no leaked browser processes");
  console.log(`Visual inspection artifacts: ${scratch}`);
});
