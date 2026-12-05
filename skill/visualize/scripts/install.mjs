import { cp, lstat, mkdir, readFile, readdir, rename } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { skill } from "./runtime.mjs";

const target = path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config"),
  "opencode", "skills", "visualize");

async function verify(directory) {
  if ((await lstat(directory)).isSymbolicLink()) throw new Error(`Symlink: ${directory}`);
  const marker = path.join(directory, "package-manifest.json");
  if (!(await lstat(marker)).isFile()) throw new Error(`Not a packaged visualize skill: ${directory}`);
  const manifest = JSON.parse(await readFile(marker, "utf8"));
  if (manifest.schema !== 1 || manifest.name !== "opencode-visualize") throw new Error("Invalid visualize package");
  const remaining = new Set([...Object.keys(manifest.files), "package-manifest.json"]);
  async function walk(base, prefix = "") {
    for (const entry of await readdir(base, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      const file = path.join(base, entry.name);
      if (entry.isDirectory()) await walk(file, relative + "/");
      else {
        if (!entry.isFile() || !remaining.delete(relative)) throw new Error(`Unexpected file: ${file}`);
        if (relative !== "package-manifest.json") {
          const hash = createHash("sha256").update(await readFile(file)).digest("hex");
          if (hash !== manifest.files[relative]) throw new Error(`Modified file: ${file}`);
        }
      }
    }
  }
  await walk(directory);
  if (remaining.size) throw new Error(`Incomplete package: ${directory}`);
}

async function setup(directory) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(directory, "scripts/setup.mjs")], { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolve() : reject(new Error(`Dependency setup exited ${code}`)));
  });
}

try {
  await verify(skill);
  const existing = await lstat(target).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing) await verify(target);
  if (path.resolve(skill) === path.resolve(target)) {
    await setup(target);
    console.log(`Ready: ${target}`);
  } else {
    await mkdir(path.dirname(target), { recursive: true });
    const staging = `${target}.incoming-${randomUUID()}`;
    await cp(skill, staging, { recursive: true, errorOnExist: true });
    await verify(staging);
    try {
      // Download before activating the new skill; a failed setup leaves an existing installation untouched.
      await setup(staging);
      if (existing) {
        const backup = `${target}.previous-${Date.now()}`;
        await rename(target, backup);
        console.log(`Previous installation retained: ${backup}`);
      }
      await rename(staging, target);
      console.log(`Ready: ${target}`);
    } catch (error) {
      console.error(`Installation incomplete; staged copy: ${staging}`);
      throw error;
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
