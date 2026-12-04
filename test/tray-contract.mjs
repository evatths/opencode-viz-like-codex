import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import path from "node:path";

const [moduleArg, imageArg] = process.argv.slice(2);
if (!moduleArg || !imageArg) throw new Error("Usage: tray-contract.mjs IMPORTABLE_TRAY_MODULE PNG");
const { default: plugin } = await import(pathToFileURL(path.resolve(moduleArg)).href);
const imagePath = path.resolve(imageArg);
let tool;
const permissions = [];
await plugin.setup({
  location: { directory: path.dirname(imagePath), project: { directory: path.dirname(imagePath) } },
  tool: { transform: async callback => callback({ add: registered => { tool = registered; } }) },
  permission: { assert: async request => { permissions.push(request); } },
});
assert.equal(tool.name, "show_images");
const result = await tool.execute({ images: [{ path: imagePath, caption: "Portable renderer verification" }] }, {
  sessionID: "ses_visualize_test", agent: "general", messageID: "msg_visualize_test",
  id: "call_visualize_test", signal: AbortSignal.timeout(5000),
});
assert.equal(result.content.length, 1);
assert.equal(result.content[0].type, "text");
assert.ok(!JSON.stringify(result.content).includes("base64"));
const bytes = await readFile(imagePath);
const image = result.metadata.imageTray.images[0];
assert.equal(image.sha256, createHash("sha256").update(bytes).digest("hex"));
assert.deepEqual(Buffer.from(image.dataUri.split(",")[1], "base64"), bytes);
assert.ok(permissions.length);
console.log(JSON.stringify({ bytes: image.bytes, width: image.width, height: image.height,
  acknowledgement: result.content[0].text, snapshot: "byte-exact; model content text-only" }));
