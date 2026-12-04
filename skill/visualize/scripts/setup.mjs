import { mkdir, copyFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { runtime, skill } from "./runtime.mjs";

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}
try {
  const { directory, cli } = await runtime();
  await mkdir(directory, { recursive: true });
  for (const name of ["package.json", "package-lock.json"])
    await copyFile(path.join(skill, "runtime", name), path.join(directory, name));
  await run("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], directory);
  await run(process.execPath, [cli, "install", "chromium", "--only-shell"], directory);
  console.log(JSON.stringify({ runtime: directory, linuxDependencies:
    `${process.execPath} ${JSON.stringify(cli)} install-deps chromium` }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
