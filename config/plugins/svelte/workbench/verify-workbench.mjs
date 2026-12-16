import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_URI } from "./server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(__dirname, "server.mjs");
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "svelte-wb-verify-"));

const child = spawn(process.execPath, [serverPath, `--data-dir=${tempDataDir}`], {
  cwd: __dirname,
  stdio: ["pipe", "pipe", "pipe"],
});

const pending = new Map();
let stdoutBuf = "";
child.stdout.on("data", (chunk) => {
  stdoutBuf += chunk.toString("utf8");
  const lines = stdoutBuf.split(/\r?\n/);
  stdoutBuf = lines.pop() || "";
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  }
});

const ENVELOPE_META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
};

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout on ${method}`)), 8000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

try {
  await rpc("server/discover", { _meta: ENVELOPE_META });
  const toolsRes = await rpc("tools/list", { _meta: ENVELOPE_META });
  const toolNames = (toolsRes.tools || []).map((t) => t.name);
  assert.ok(toolNames.includes("open_radar"), "Missing open_radar");
  assert.ok(toolNames.includes("open_studio"), "Missing open_studio");
  assert.ok(toolNames.includes("workbench_get_state"), "Missing workbench_get_state");

  const res = await rpc("resources/read", { uri: APP_URI, _meta: ENVELOPE_META });
  assert.equal(res.contents[0].mimeType, "text/html;profile=mcp-app");
  assert.ok(res.contents[0].text.length > 100 && res.contents[0].text.length < 10 * 1024 * 1024);

  const radar = await rpc("tools/call", {
    name: "open_radar",
    arguments: { workspace: "c:/Users/johng/source/repos/RPGlitch/src" },
    _meta: ENVELOPE_META,
  });
  assert.equal(radar.structuredContent.view, "radar");
  assert.ok(radar.structuredContent.scanned > 0);

  const studio = await rpc("tools/call", { name: "open_studio", arguments: {}, _meta: ENVELOPE_META });
  assert.equal(studio.structuredContent.view, "studio");
  assert.ok(studio.structuredContent.pitfalls.length >= 10);

  console.log("GATE_4_WORKBENCH_PASS: server/discover, ui:// MIME, open_radar, open_studio");
} finally {
  child.kill();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
}
