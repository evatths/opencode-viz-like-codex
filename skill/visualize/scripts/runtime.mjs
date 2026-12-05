import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const skill = fileURLToPath(new URL("../", import.meta.url));
export const setupCommand = `node ${JSON.stringify(path.join(skill, "scripts/setup.mjs"))}`;
export const setupHint = `Setup installs pinned Playwright 1.65.2 and its Chromium headless shell (requires Node.js 22+ and npm; Linux may need Chromium system libraries).\nRun: ${setupCommand}`;
export async function runtime() {
  const lock = await readFile(path.join(skill, "runtime/package-lock.json"));
  const hash = createHash("sha256").update(lock).digest("hex").slice(0, 20);
  const directory = path.join(process.env.XDG_CACHE_HOME || path.join(homedir(), ".cache"),
    "opencode-visualize/runtime", hash);
  const playwright = path.join(directory, "node_modules/playwright");
  return { directory, playwright, cli: path.join(playwright, "cli.js") };
}
export async function loadPlaywright() {
  const { playwright } = await runtime();
  try {
    return await import(pathToFileURL(path.join(playwright, "index.mjs")).href);
  } catch (error) {
    throw new Error(`Missing locked Playwright runtime.\n${setupHint}`, { cause: error });
  }
}
