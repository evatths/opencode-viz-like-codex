import { readFile, writeFile, rename, unlink, stat, mkdir } from "node:fs/promises";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { loadPlaywright, skill, setupCommand, runtime } from "./runtime.mjs";

const filename = fileURLToPath(import.meta.url);
const MAX_PIXELS = 16_000_000, MAX_BYTES = 5 * 1024 * 1024;

async function capture({ input, stage, width, theme }) {
  if ((await stat(input)).size > 1024 * 1024) throw new Error("Fragment exceeds 1 MiB");
  const fragment = await readFile(input, "utf8");
  if (!fragment.trim()) throw new Error("Empty fragment");
  const css = await readFile(path.join(skill, "styles.css"), "utf8");
  const { chromium } = await loadPlaywright();
  let server;
  try {
    server = await chromium.launchServer({ headless: true, chromiumSandbox: true, timeout: 8000 });
  } catch (error) {
    const { cli } = await runtime();
    throw new Error(`${error.message}\nRun setup: ${setupCommand}\nLinux libraries: node ${JSON.stringify(cli)} install-deps chromium\nSandbox failures are not bypassed.`);
  }
  process.send({ browserPID: server.process().pid });
  try {
    const browser = await chromium.connect(server.wsEndpoint());
    const context = await browser.newContext({ viewport: { width, height: 600 },
      deviceScaleFactor: 2, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    const errors = [];
    await context.route("**/*", route => {
      errors.push(`External resource blocked: ${route.request().url().slice(0, 200)}`);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.setContent('<body style="margin:0"><iframe title="Diagram" sandbox="allow-scripts" style="display:block;border:0;width:100%;height:600px"></iframe></body>');
    const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
    await page.locator("iframe").evaluate((el, source) => { el.srcdoc = source; },
      `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><style>${css}</style></head><body>${fragment}</body></html>`);
    const frame = page.locator("iframe").contentFrame();
    await frame.locator("body > :first-child").waitFor({ state: "attached" });
    await frame.locator("body").evaluate(async () => {
      await Promise.race([
        (async () => {
          await document.fonts.ready;
          if (window.__vizReady) await window.__vizReady;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        })(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Readiness timed out (5s)")), 5000)),
      ]);
    });
    const measure = () => frame.locator("body").evaluate(() => ({
      height: Math.ceil(document.body.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth > innerWidth,
      empty: !document.body.innerText.trim() && !document.querySelector("svg,canvas,img"),
    }));
    function check(box) {
      if (box.empty || box.overflow || box.height <= 0 ||
          box.height * 2 > 8192 || box.height * width * 4 > MAX_PIXELS)
        throw new Error(`Invalid screenshot geometry: ${JSON.stringify(box)}`);
    }
    // Recheck after resizing: viewport-height units and ResizeObservers can change layout.
    let box = await measure();
    for (let i = 0; i < 3; i++) {
      check(box);
      await page.locator("iframe").evaluate((el, height) => { el.style.height = `${height}px`; }, box.height);
      await frame.locator("body").evaluate(() =>
        new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const next = await measure();
      check(next);
      if (next.height === box.height) break;
      if (i === 2) throw new Error("Unstable screenshot geometry; avoid viewport-height layouts");
      box = next;
    }
    const bytes = await page.locator("iframe").screenshot({ animations: "disabled", type: "png" });
    if (errors.length) throw new Error(errors.join("\n").slice(0, 4000));
    const pixelWidth = bytes.readUInt32BE(16), pixelHeight = bytes.readUInt32BE(20);
    if (bytes.length > MAX_BYTES || pixelWidth > 8192 || pixelHeight > 8192 ||
        pixelWidth * pixelHeight > MAX_PIXELS) throw new Error("PNG exceeds image-tray limits");
    await writeFile(stage, bytes, { flag: "wx" });
    return { width: pixelWidth, height: pixelHeight, bytes: bytes.length };
  } finally {
    await server.close();
  }
}

function supervise(options) {
  return new Promise((resolve, reject) => {
    const worker = fork(filename, ["--worker"], { stdio: ["ignore", "ignore", "pipe", "ipc"] });
    let result, errorText = "", browserPID, timedOut = false;
    worker.stderr.on("data", chunk => { errorText = (errorText + chunk).slice(-6000); });
    const killBrowser = () => {
      if (browserPID) {
        // Playwright launches Chromium in its own process group on macOS/Linux.
        try { process.kill(-browserPID, "SIGKILL"); } catch { /* already closed */ }
      }
    };
    const stop = () => { killBrowser(); worker.kill("SIGKILL"); };
    const interrupt = () => { errorText = "Render interrupted"; stop(); };
    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, 20_000);
    worker.on("message", message => {
      if (message.browserPID) browserPID = message.browserPID;
      if (message.result) result = message.result;
    });
    worker.on("error", reject);
    worker.on("exit", code => {
      clearTimeout(timer);
      process.removeListener("SIGINT", interrupt);
      process.removeListener("SIGTERM", interrupt);
      killBrowser();
      if (code === 0 && result) resolve(result);
      else reject(new Error(timedOut ? "Render timed out (20s)" : errorText.trim() || `Renderer exited ${code}`));
    });
    worker.send(options);
  });
}

if (process.argv[2] === "--worker") {
  process.once("message", async options => {
    try { process.send({ result: await capture(options) }); process.disconnect(); }
    catch (error) { console.error(error.message); process.exit(1); }
  });
} else {
  let stage;
  try {
    const args = process.argv.slice(2);
    const inputArg = args.shift();
    const outputArg = args[0] && !args[0].startsWith("--") ? args.shift() : undefined;
    const flags = args;
    if (!inputArg || inputArg.startsWith("--") || flags.length % 2)
      throw new Error("Usage: render.mjs INPUT.html|- [OUTPUT.png] [--width 736] [--theme dark|light]");
    let width = 736, theme = "dark";
    for (let i = 0; i < flags.length; i += 2) {
      if (flags[i] === "--width") width = Number(flags[i + 1]);
      else if (flags[i] === "--theme") theme = flags[i + 1];
      else throw new Error(`Unknown option: ${flags[i]}`);
    }
    if (!Number.isInteger(width) || width < 320 || width > 1024 || !["dark", "light"].includes(theme))
      throw new Error("Width must be an integer 320–1024; theme must be dark or light");
    let input, output;
    if (inputArg === "-" || !outputArg) {
      const session = process.env.OPENCODE_SESSION_ID || "standalone";
      if (!/^[a-zA-Z0-9_-]+$/.test(session)) throw new Error("Invalid OPENCODE_SESSION_ID");
      const directory = path.resolve(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local/share"),
        "opencode-visualize", session);
      await mkdir(directory, { recursive: true });
      const base = path.join(directory, `diagram-${randomUUID()}`);
      if (inputArg === "-") {
        const chunks = [];
        let size = 0;
        for await (const chunk of process.stdin) {
          size += chunk.length;
          if (size > 1024 * 1024) throw new Error("Fragment exceeds 1 MiB");
          chunks.push(chunk);
        }
        const fragment = Buffer.concat(chunks);
        if (!fragment.toString("utf8").trim()) throw new Error("Empty fragment");
        input = `${base}.html`;
        await writeFile(input, fragment, { flag: "wx" });
      } else input = path.resolve(inputArg);
      output = outputArg ? path.resolve(outputArg) : `${base}.png`;
    } else {
      input = path.resolve(inputArg);
      output = path.resolve(outputArg);
    }
    if (input === output) throw new Error("Input and output must differ");
    stage = `${output}.${randomUUID()}.tmp`;
    const result = await supervise({ input, stage, width, theme });
    await rename(stage, output);
    console.log(JSON.stringify({ input, output, ...result }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (stage) await unlink(stage).catch(error => { if (error.code !== "ENOENT") throw error; });
  }
}
