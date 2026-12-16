#!/usr/bin/env node
// perchance.js — Unified MCP server entry point for the Perchance plugin (v3.0.0).
//
// Stdio transport; exposes consolidated Perchance tools, Perchance Studio MCP App
// resource (ui://perchance/studio.html), AST static analysis, and Companion Bridge integration.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { McpServer, fromJsonSchema } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { APP_URI, TOOLS, DISPATCH, setDataDir } from "./perchance-tools.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function ensureCompanionBridge() {
  if (process.env.PERCHANCE_NO_AUTO_BRIDGE === "1") return;
  const workerPath = path.resolve(__dirname, "../sidecars/perchance-companion-bridge/bridge-worker.cjs");
  if (!fs.existsSync(workerPath)) return;
  try {
    const child = spawn(process.execPath, [workerPath], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  } catch (err) {
    console.error("[perchance] failed to start companion bridge:", err && err.message ? err.message : err);
  }
}

ensureCompanionBridge();

function parseDataDir(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--data-dir=")) return arg.slice("--data-dir=".length).trim();
    if (arg === "--data-dir" && argv[i + 1]) return argv[i + 1].trim();
  }
  return process.env.PERCHANCE_DATA_DIR || path.resolve(__dirname, "../.data");
}

setDataDir(parseDataDir(process.argv.slice(2)));

function loadStudioHtml() {
  const overridePath = process.env.PERCHANCE_APP_HTML;
  const htmlPath = overridePath
    ? path.resolve(overridePath)
    : path.resolve(__dirname, "../dist/studio.html");
  if (!fs.existsSync(htmlPath)) {
    throw new Error(
      `Perchance Studio UI bundle not found at ${htmlPath}. Run 'npm run build:app' in the plugin directory.`
    );
  }
  return fs.readFileSync(htmlPath, "utf8");
}

function createServer() {
  const server = new McpServer(
    { name: "perchance", version: "3.0.0" },
    { capabilities: { tools: {}, resources: {} } }
  );

  server.registerResource(
    "perchance-studio-ui",
    APP_URI,
    {
      title: "Perchance Studio",
      description: "Interactive Perchance Studio MCP App (Bridge, AST Analyzer, Logs, Deploy Gate)",
      mimeType: "text/html;profile=mcp-app",
      _meta: { ui: { prefersBorder: false } },
    },
    async () => ({
      contents: [
        {
          uri: APP_URI,
          mimeType: "text/html;profile=mcp-app",
          text: loadStudioHtml(),
        },
      ],
    })
  );

  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        ...(tool.title ? { title: tool.title } : {}),
        description: tool.description,
        inputSchema: fromJsonSchema(tool.inputSchema),
        ...(tool._meta ? { _meta: tool._meta } : {}),
      },
      async (args) => {
        const fn = DISPATCH[tool.name];
        const t0 = Date.now();
        try {
          const result = await fn(args || {});
          const elapsed = Date.now() - t0;
          if (result && typeof result === "object" && result._structuredContent) {
            const structuredContent = result._structuredContent;
            const modelPayload = { ...result };
            delete modelPayload._structuredContent;
            modelPayload.ms = elapsed;
            return {
              content: [{ type: "text", text: JSON.stringify(modelPayload) }],
              structuredContent,
            };
          }
          if (result && typeof result === "object") result.ms = elapsed;
          return { content: [{ type: "text", text: JSON.stringify(result) }] };
        } catch (e) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  ok: false,
                  error: String((e && e.message) || e),
                  ms: Date.now() - t0,
                }),
              },
            ],
          };
        }
      }
    );
  }

  return server;
}

serveStdio(createServer, {
  legacy: "reject",
  onerror: (e) => {
    console.error("[perchance] serveStdio error:", (e && e.message) || e);
  },
});

process.on("unhandledRejection", (e) => {
  console.error("[perchance] unhandled rejection:", (e && e.message) || e);
});
process.on("uncaughtException", (e) => {
  console.error("[perchance] uncaught:", (e && e.message) || e);
});
