#!/usr/bin/env node
import { McpServer, fromJsonSchema } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import url from "node:url";
import { scanPath } from "../scripts/lib/rules-engine.mjs";

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
export const APP_URI = "ui://svelte-workbench/app.html";

function parseDataDir(argv = []) {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--data-dir=")) return argv[i].slice("--data-dir=".length).trim();
    if (argv[i] === "--data-dir" && argv[i + 1]) return argv[i + 1].trim();
  }
  return path.join(__dirname, ".data");
}

const DATA_DIR = parseDataDir(process.argv.slice(2));

async function readJsonFile(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

function parsePitfalls() {
  const files = [
    path.join(PLUGIN_ROOT, "skills/svelte-runes/PITFALLS.md"),
    path.join(PLUGIN_ROOT, "skills/svelte-ui-craft/PITFALLS.md"),
  ];
  const entries = [];
  const re = /^###\s+`(\[PF-[A-Z]+-\d+\])`\s+(.+?)\s+\(Occurrences:\s*(\d+)\)/gm;
  for (const f of files) {
    if (!fsSync.existsSync(f)) continue;
    const text = fsSync.readFileSync(f, "utf8");
    let m;
    while ((m = re.exec(text)) !== null) {
      entries.push({ id: m[1], title: m[2], occurrences: Number(m[3]) });
    }
  }
  return entries;
}

function createServer() {
  const server = new McpServer(
    { name: "svelte-workbench", version: "2.0.0" },
    { capabilities: { tools: {}, resources: {} } }
  );

server.registerResource(
  "workbench-ui",
  APP_URI,
  {
    title: "Svelte 5 Workbench",
    description: "Interactive Svelte 5 compliance radar, card, and studio.",
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const htmlPath = process.env.SVELTE_WORKBENCH_HTML || path.join(__dirname, "dist/index.html");
    const html = await fs.readFile(htmlPath, "utf8");
    return { contents: [{ uri: APP_URI, mimeType: "text/html;profile=mcp-app", text: html }] };
  }
);

server.registerTool(
  "open_radar",
  {
    title: "Svelte Radar",
    description: "Scan a workspace for Svelte 4/5 compliance issues and open or refresh the Svelte Radar side pane.",
    inputSchema: fromJsonSchema({
      type: "object",
      properties: { workspace: { type: "string", description: "Optional workspace or directory path." } },
    }),
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": { entrypoints: [{ type: "aux_pane", title: "Svelte Radar" }] },
    },
  },
  async (args) => {
    const target = path.resolve(args?.workspace || process.cwd());
    const report = fsSync.existsSync(target) ? scanPath(target) : { scanned: 0, errors: 0, warnings: 0, files: [] };
    const historyPath = path.join(DATA_DIR, "history.json");
    const history = await readJsonFile(historyPath, []);
    history.unshift({ workspace: target, scanned: report.scanned, errors: report.errors, warnings: report.warnings, timestamp: new Date().toISOString() });
    await writeJsonFile(historyPath, history.slice(0, 20));

    return {
      content: [{ type: "text", text: `Svelte Radar: scanned ${report.scanned} files (${report.errors} errors, ${report.warnings} warnings).` }],
      structuredContent: { view: "radar", workspace: target, ...report },
    };
  }
);

server.registerTool(
  "render_compliance_card",
  {
    title: "Svelte Compliance Card",
    description: "Render a compact inline Svelte 5 compliance summary card for a file or directory.",
    inputSchema: fromJsonSchema({
      type: "object",
      properties: { target: { type: "string", description: "Optional file or directory path." } },
    }),
    _meta: { ui: { resourceUri: APP_URI } },
  },
  async (args) => {
    const target = path.resolve(args?.target || process.cwd());
    const report = fsSync.existsSync(target) ? scanPath(target) : { scanned: 0, errors: 0, warnings: 0, files: [] };
    return {
      content: [{ type: "text", text: `Svelte 5 check: ${report.scanned} scanned, ${report.errors} errors, ${report.warnings} warnings.` }],
      structuredContent: { view: "card", ...report },
    };
  }
);

server.registerTool(
  "open_studio",
  {
    title: "Svelte Studio",
    description: "Open the full-page Svelte Studio showing audit history and PITFALLS.md graduation status.",
    inputSchema: fromJsonSchema({ type: "object", properties: {} }),
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": { entrypoints: [{ type: "global", title: "Svelte Studio" }] },
    },
  },
  async () => {
    const history = await readJsonFile(path.join(DATA_DIR, "history.json"), []);
    const pitfalls = parsePitfalls();
    return {
      content: [{ type: "text", text: `Svelte Studio loaded (${history.length} audit runs, ${pitfalls.length} tracked pitfalls).` }],
      structuredContent: { view: "studio", history, pitfalls },
    };
  }
);

server.registerTool(
  "workbench_get_state",
  {
    title: "Get Workbench State",
    description: "App-only state reader for audit history and pitfalls.",
    inputSchema: fromJsonSchema({ type: "object", properties: {} }),
    _meta: { ui: { visibility: ["app"] } },
  },
  async () => {
    const history = await readJsonFile(path.join(DATA_DIR, "history.json"), []);
    const pitfalls = parsePitfalls();
    return { content: [{ type: "text", text: "OK" }], structuredContent: { history, pitfalls } };
  }
);

server.registerTool(
  "workbench_save_note",
  {
    title: "Save Workbench Note",
    description: "App-only state writer for persisting triage notes.",
    inputSchema: fromJsonSchema({
      type: "object",
      properties: { note: { type: "string" } },
      required: ["note"],
    }),
    _meta: { ui: { visibility: ["app"] } },
  },
  async (args) => {
    await writeJsonFile(path.join(DATA_DIR, "state.json"), { note: args?.note || "", updatedAt: new Date().toISOString() });
    return { content: [{ type: "text", text: "Saved" }], structuredContent: { ok: true } };
  }
);

  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(url.fileURLToPath(import.meta.url));
if (isMain) {
  await serveStdio(() => createServer(), { legacy: "reject" });
}
