import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const serverPath = path.join(__dirname, "perchance.js");
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "perchance-verify-"));

const child = spawn(process.execPath, [serverPath, `--data-dir=${tempDataDir}`], {
  cwd: rootDir,
  env: { ...process.env, PERCHANCE_NO_AUTO_BRIDGE: "1" },
  stdio: ["pipe", "pipe", "pipe"],
});

let stderrBuf = "";
child.stderr.on("data", (chunk) => {
  stderrBuf += chunk.toString("utf8");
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
      if (msg.error) reject(new Error(`RPC ${msg.id} error: ${JSON.stringify(msg.error)}`));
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
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`RPC timeout for ${method} (stderr: ${stderrBuf})`));
    }, 10000);
    pending.set(id, {
      resolve: (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    const fullParams = { ...params, _meta: { ...(params._meta || {}), ...ENVELOPE_META } };
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params: fullParams }) + "\n");
  });
}

function notify(method, params = {}) {
  const fullParams = { ...params, _meta: { ...(params._meta || {}), ...ENVELOPE_META } };
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params: fullParams }) + "\n");
}

try {
  const initRes = await rpc("server/discover", {});
  assert.ok(initRes.capabilities?.tools, "tools capability missing");
  assert.ok(initRes.capabilities?.resources, "resources capability missing");

  const resList = await rpc("resources/list");
  assert.ok(
    resList.resources.some((r) => r.uri === "ui://perchance/studio.html"),
    "Studio UI resource missing from resources/list"
  );

  const resRead = await rpc("resources/read", { uri: "ui://perchance/studio.html" });
  const htmlEntry = resRead.contents[0];
  assert.equal(htmlEntry.mimeType, "text/html;profile=mcp-app");
  assert.ok(htmlEntry.text.includes("Perchance Studio"), "Studio HTML missing title");
  assert.ok(Buffer.byteLength(htmlEntry.text, "utf8") < 10 * 1024 * 1024, "Studio HTML exceeds 10 MiB");
  assert.ok(!/<script[^>]+src=/i.test(htmlEntry.text), "External script src found in Studio HTML");
  assert.ok(!/<link[^>]+href=/i.test(htmlEntry.text), "External link href found in Studio HTML");
  assert.ok(htmlEntry.text.includes("Deploy Bundle"), "Studio HTML missing Deploy Bundle drawer");
  assert.ok(htmlEntry.text.includes("Code Check"), "Studio HTML missing Code Check section");
  assert.ok(htmlEntry.text.includes("Live Browser Logs"), "Studio HTML missing Live Browser Logs drawer");

  const toolsRes = await rpc("tools/list");
  const tools = toolsRes.tools;
  assert.equal(tools.length, 23, `Expected 23 tools, got ${tools.length}`);

  const byName = new Map(tools.map((t) => [t.name, t]));
  assert.ok(!byName.has("perchance_agent_prompt"), "perchance_agent_prompt should be removed");
  assert.ok(!byName.has("perchance_bridge_status"), "perchance_bridge_status should be merged");

  const studio = byName.get("perchance_studio");
  assert.ok(studio, "perchance_studio missing");
  assert.equal(studio._meta?.ui?.resourceUri, "ui://perchance/studio.html");
  const entrypoints = studio._meta?.["com.google.antigravity/ui"]?.entrypoints || [];
  assert.ok(entrypoints.some((e) => e.type === "aux_pane"), "aux_pane entrypoint missing");
  assert.ok(entrypoints.some((e) => e.type === "global"), "global entrypoint missing");

  const appOnly = tools.filter((t) => t._meta?.ui?.visibility?.includes("app"));
  assert.equal(appOnly.length, 5, `Expected 5 app-only tools, got ${appOnly.length}`);
  assert.ok(byName.has("perchance_app_weld"), "perchance_app_weld missing");

  const aiActions = byName.get("perchance_ai")?.inputSchema?.properties?.action?.enum || [];
  for (const act of ["send", "read", "status", "stop"]) {
    assert.ok(aiActions.includes(act), `perchance_ai missing action: ${act}`);
  }

  const swarmActions = byName.get("perchance_swarm")?.inputSchema?.properties?.action?.enum || [];
  for (const act of ["findings", "outline", "find_usages", "search", "imports", "html_map", "read_source", "propose_edit", "proposal_status", "sample"]) {
    assert.ok(swarmActions.includes(act), `perchance_swarm missing action: ${act}`);
  }

  for (const inlineTool of ["perchance_status", "perchance_analyze", "perchance_logs", "perchance_deploy"]) {
    assert.equal(
      byName.get(inlineTool)?._meta?.ui?.resourceUri,
      "ui://perchance/studio.html",
      `${inlineTool} missing inline UI resourceUri`
    );
  }

  const studioCall = await rpc("tools/call", { name: "perchance_studio", arguments: {} });
  assert.ok(studioCall.structuredContent, "perchance_studio missing structuredContent");
  assert.equal(studioCall.structuredContent.mode, "studio");

  const statusCall = await rpc("tools/call", { name: "perchance_status", arguments: {} });
  assert.ok(statusCall.structuredContent?.bridge, "perchance_status missing bridge in structuredContent");
  assert.ok(statusCall.structuredContent?.session, "perchance_status missing session in structuredContent");

  const appStateCall = await rpc("tools/call", { name: "perchance_app_state", arguments: {} });
  const appStateJson = JSON.parse(appStateCall.content[0].text);
  assert.equal(appStateJson.ok, true);
  assert.equal(appStateJson.dataDir, tempDataDir);

  const appLogsCall = await rpc("tools/call", { name: "perchance_app_logs", arguments: {} });
  assert.ok(!appLogsCall.isError, "perchance_app_logs should not throw when browser is idle");
  const appLogsJson = JSON.parse(appLogsCall.content[0].text);
  assert.equal(appLogsJson.ok, true);
  assert.equal(appLogsJson.running, false);

  const appAnalyzeCall = await rpc("tools/call", {
    name: "perchance_app_analyze",
    arguments: { name: "nonexistent-generator-check", pull: true },
  });
  const appAnalyzeText = appAnalyzeCall.content[0].text;
  assert.ok(!appAnalyzeText.includes("catch is not a function"), "session.pull().catch TypeError regressed");

  console.log("OK: All 23 tools, ui://perchance/studio.html resource, _meta, and structuredContent verified.");
} finally {
  child.kill();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
}
