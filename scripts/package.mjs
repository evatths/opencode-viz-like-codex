import { mkdir, readFile, writeFile, copyFile, lstat, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = ["SKILL.md", "references/design.md", "styles.css", "scripts/render.mjs",
  "scripts/setup.mjs", "scripts/runtime.mjs", "scripts/install.mjs", "runtime/package.json", "runtime/package-lock.json",
  "LICENSE", "PROVENANCE.md"];
const target = path.join(root, "dist/visualize");
// Never follow a pre-existing output symlink or overwrite unrelated package content.
async function realDirectory(directory) {
  await mkdir(directory, { recursive: true });
  if ((await lstat(directory)).isSymbolicLink()) throw new Error(`Output must not be a symlink: ${directory}`);
}
await realDirectory(path.join(root, "dist"));
await realDirectory(target);
async function checkOutput(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory() && files.some(file => file.startsWith(name + "/")))
      await checkOutput(path.join(directory, entry.name), name + "/");
    else if (!entry.isFile() || ![...files, "package-manifest.json"].includes(name))
      throw new Error(`Unexpected output entry: ${name}`);
  }
}
await checkOutput(target);
const hashes = {};
for (const name of files) {
  const destination = path.join(target, name);
  await realDirectory(path.dirname(destination));
  const existing = await lstat(destination).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing && !existing.isFile()) throw new Error(`Output must be a regular file: ${destination}`);
  const source = path.join(root, ["LICENSE", "PROVENANCE.md"].includes(name) ? "" : "skill/visualize", name);
  hashes[name] = createHash("sha256").update(await readFile(source)).digest("hex");
  await copyFile(source, destination);
}
let revision = null;
try { revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch {}
const { version } = JSON.parse(await readFile(path.join(root, "package.json")));
const manifestPath = path.join(target, "package-manifest.json");
const manifestStat = await lstat(manifestPath).catch(error => { if (error.code !== "ENOENT") throw error; });
if (manifestStat && !manifestStat.isFile()) throw new Error("Manifest must be a regular file");
await writeFile(manifestPath, JSON.stringify({ schema: 1, name: "opencode-visualize", version, revision, files: hashes }, null, 2) + "\n");
console.log(target);
