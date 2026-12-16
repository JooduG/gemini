import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  APP_URI,
  MAX_CHUNK_SIZE,
  build_supabase_headers,
  chunk_content,
} from "./developer-database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const serverPath = path.join(__dirname, "developer-database.js");

// 1. Unit assertions: chunk_content & build_supabase_headers
const longText = Array.from({ length: 120 }, (_, i) => `Line ${i}: ${"x".repeat(45)}`).join("\n");
const chunks = chunk_content(longText, ".md");
assert.ok(chunks.length >= 3, `Expected >= 3 chunks, got ${chunks.length}`);
for (const c of chunks) {
  assert.ok(c.length <= MAX_CHUNK_SIZE, `Chunk exceeded ${MAX_CHUNK_SIZE} chars (${c.length})`);
}

const opaqueHeaders = build_supabase_headers("sb_secret_example_key");
assert.equal(opaqueHeaders.apikey, "sb_secret_example_key");
assert.equal(opaqueHeaders.Authorization, undefined, "Opaque sb_ key must not set Authorization");

const jwtHeaders = build_supabase_headers("eyJhbGciOiJIUzI1NiJ9.payload.sig");
assert.equal(jwtHeaders.apikey, "eyJhbGciOiJIUzI1NiJ9.payload.sig");
assert.equal(jwtHeaders.Authorization, "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig");

// 2. MCP v2 stdio smoke test
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "devdb-verify-"));
const child = spawn(process.execPath, [serverPath, `--data-dir=${tempDataDir}`], {
  cwd: rootDir,
  env: {
    ...process.env,
    PINECONE_API_KEY: "",
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
  },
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

try {
  const initRes = await rpc("server/discover", {});
  assert.ok(initRes.capabilities?.tools, "tools capability missing");
  assert.ok(initRes.capabilities?.resources, "resources capability missing");

  const resList = await rpc("resources/list");
  assert.ok(
    resList.resources.some((r) => r.uri === APP_URI),
    "Database Explorer UI resource missing from resources/list",
  );

  const resRead = await rpc("resources/read", { uri: APP_URI });
  const htmlEntry = resRead.contents[0];
  assert.equal(htmlEntry.mimeType, "text/html;profile=mcp-app");
  assert.ok(htmlEntry.text.includes("Database Explorer"), "Explorer HTML missing title");
  assert.ok(Buffer.byteLength(htmlEntry.text, "utf8") < 10 * 1024 * 1024, "Explorer HTML exceeds 10 MiB");
  assert.ok(!/<script[^>]+src=/i.test(htmlEntry.text), "External script src found in Explorer HTML");
  assert.ok(!/<link[^>]+href=/i.test(htmlEntry.text), "External link href found in Explorer HTML");

  const toolsRes = await rpc("tools/list");
  const tools = toolsRes.tools;
  assert.equal(tools.length, 7, `Expected 7 tools, got ${tools.length}`);

  const byName = new Map(tools.map((t) => [t.name, t]));
  const explorer = byName.get("explorer");
  assert.ok(explorer, "explorer tool missing");
  assert.equal(explorer._meta?.ui?.resourceUri, APP_URI);
  const entrypoints = explorer._meta?.["com.google.antigravity/ui"]?.entrypoints || [];
  assert.ok(entrypoints.some((e) => e.type === "aux_pane"), "aux_pane entrypoint missing");
  assert.ok(entrypoints.some((e) => e.type === "global"), "global entrypoint missing");

  for (const bgTool of ["search", "ingest", "status", "prune", "archive", "search_archive"]) {
    const toolDef = byName.get(bgTool);
    assert.ok(toolDef, `${bgTool} missing`);
    assert.equal(toolDef._meta?.ui?.resourceUri, undefined, `${bgTool} should not have resourceUri`);
  }

  const explorerCall = await rpc("tools/call", { name: "explorer", arguments: {} });
  assert.ok(explorerCall.structuredContent, "explorer missing structuredContent");
  assert.equal(explorerCall.structuredContent.mode, "explorer");
  assert.equal(explorerCall.structuredContent.config?.dataDir, tempDataDir);

  console.log("OK: Unit assertions, 7 tools, ui://developer-database/explorer.html, _meta, and structuredContent verified.");
} finally {
  child.kill();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
}
