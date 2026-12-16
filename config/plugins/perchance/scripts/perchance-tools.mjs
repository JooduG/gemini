// perchance-tools.mjs — Consolidated tool schemas & dispatch table for the Perchance MCP server (v3.0.0).
// 17 model-facing tools (including perchance_studio) + 4 app-only tools for the Studio UI.

import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { deployBundle, MAX_BUNDLE_BYTES } from "./deploy.js";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { PerchanceSession } = require("./perchance-core.cjs");
const Dev = require("./dev-core.cjs");
const Proj = require("./project-core.cjs");

export const APP_URI = "ui://perchance/studio.html";
export const session = new PerchanceSession();

const INLINE_UI_META = { ui: { resourceUri: APP_URI } };
const APP_ONLY_META = { ui: { visibility: ["app"] } };
const STUDIO_META = {
  ui: { resourceUri: APP_URI },
  "com.google.antigravity/ui": {
    entrypoints: [
      { type: "aux_pane", title: "Perchance Studio" },
      { type: "global", title: "Perchance Studio" },
    ],
  },
};

let configuredDataDir = path.resolve(__dirname, "../.data");

export function setDataDir(dir) {
  if (dir && typeof dir === "string" && dir.trim()) {
    configuredDataDir = path.resolve(dir.trim());
  }
}

export function getDataDir() {
  return configuredDataDir;
}

export function getMirrorRoot() {
  return path.join(configuredDataDir, "mirrors");
}

function listMirrors() {
  const root = getMirrorRoot();
  if (!fs.existsSync(root)) return [];
  const entries = [];
  for (const name of fs.readdirSync(root)) {
    const dirPath = path.join(root, name);
    try {
      const stat = fs.statSync(dirPath);
      if (!stat.isDirectory()) continue;
      const dslPath = path.join(dirPath, "main.pjs");
      const htmlPath = path.join(dirPath, "index.html");
      const hasDsl = fs.existsSync(dslPath);
      const hasHtml = fs.existsSync(htmlPath);
      if (!hasDsl && !hasHtml) continue;
      const mtimeMs = Math.max(
        hasDsl ? fs.statSync(dslPath).mtimeMs : 0,
        hasHtml ? fs.statSync(htmlPath).mtimeMs : 0
      );
      entries.push({
        name,
        hasDsl,
        hasHtml,
        updatedAt: new Date(mtimeMs || stat.mtimeMs).toISOString(),
      });
    } catch {}
  }
  return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function normalizeGeneratorSlug(input) {
  if (!input || typeof input !== "string") return "";
  let raw = input.trim();
  if (!raw) return "";
  raw = raw.replace(/^https?:\/\/(?:www\.)?perchance\.org\//i, "");
  raw = raw.split(/[?#]/)[0];
  return raw.replace(/^\/+|\/+$/g, "").trim();
}

/**
 * Resolves DSL (main.pjs) and HTML (index.html) source code for a generator.
 */
async function resolveGeneratorSource(name) {
  let target = normalizeGeneratorSlug(name) || (session && session.generator);
  const mirrorRoot = getMirrorRoot();

  if (!target) {
    const mirrors = listMirrors();
    if (mirrors.length) target = mirrors[0].name;
  }

  let dsl = "";
  let html = "";
  let source = "none";

  if (session && session.page && (!name || session.generator === name)) {
    try {
      const liveDsl = await session.read({ pane: "model", limit: 20000 });
      const liveHtml = await session.read({ pane: "output", limit: 20000 });
      const stripLineNum = (l) => (typeof l === "string" ? l.replace(/^\d+\|/, "") : l?.text || "");
      if (liveDsl && liveDsl.ok) dsl = liveDsl.lines.map(stripLineNum).join("\n");
      if (liveHtml && liveHtml.ok) html = liveHtml.lines.map(stripLineNum).join("\n");
      if (dsl || html) source = `live:${session.generator}`;
    } catch {}
  }

  if (!dsl && !html && target) {
    const dslPath = path.join(mirrorRoot, target, "main.pjs");
    const htmlPath = path.join(mirrorRoot, target, "index.html");
    if (fs.existsSync(dslPath)) dsl = fs.readFileSync(dslPath, "utf8");
    if (fs.existsSync(htmlPath)) html = fs.readFileSync(htmlPath, "utf8");
    if (dsl || html) source = `mirror:${target}`;
  }

  return { dsl, html, generator: target || "unknown", source };
}

/**
 * Communication helper with the Companion Bridge Sidecar.
 */
function queryCompanionBridge(pathName, method = "GET", body = null) {
  return new Promise((resolve) => {
    const credPath = path.resolve(
      __dirname,
      "../sidecars/perchance-companion-bridge/.bridge-credentials.json"
    );
    let port = 8765;
    try {
      if (fs.existsSync(credPath)) {
        const c = JSON.parse(fs.readFileSync(credPath, "utf8"));
        if (c.port) port = c.port;
      }
    } catch {}

    const headers = {
      "Content-Type": "application/json",
      "X-Weld-Pair": "1",
    };

    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: pathName,
        method,
        headers,
        timeout: 15000,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve({ ok: false, error: "Non-JSON response from bridge: " + data });
          }
        });
      }
    );

    req.on("error", (err) => {
      resolve({ ok: false, error: "Companion Bridge Sidecar is not reachable: " + err.message });
    });
    req.on("timeout", () => {
      req.destroy();
      resolve({ ok: false, error: "Companion Bridge request timed out" });
    });

    if (body) req.write(typeof body === "string" ? body : JSON.stringify(body));
    req.end();
  });
}

function callBridgeTool(toolName, args = {}) {
  const credPath = path.resolve(
    __dirname,
    "../sidecars/perchance-companion-bridge/.bridge-credentials.json"
  );
  let token = "";
  try {
    if (fs.existsSync(credPath)) {
      token = JSON.parse(fs.readFileSync(credPath, "utf8")).token || "";
    }
  } catch {}

  const postData = JSON.stringify({
    id: Date.now(),
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: toolName,
      arguments: args,
    },
  });

  return queryCompanionBridge("/mcp/" + token, "POST", postData).then((reply) => {
    if (reply && reply.result && reply.result.content && reply.result.content[0]) {
      const rawText = reply.result.content[0].text;
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {}
      if (reply.result.isError) {
        const msg = parsed?.error || rawText || "Weld live-tab request failed.";
        return { ok: false, error: msg, userMessage: String(msg) };
      }
      return parsed !== null ? parsed : { ok: true, output: rawText };
    }
    return reply;
  });
}

async function collectStatusSnapshot() {
  const [sessionStatus, bridgeStatus] = await Promise.all([
    Promise.resolve(session.status()).catch((e) => ({ ok: false, error: String(e) })),
    queryCompanionBridge("/status"),
  ]);
  const mirrors = listMirrors();
  return {
    session: sessionStatus,
    bridge: bridgeStatus,
    mirrors,
    dataDir: configuredDataDir,
  };
}

async function runAnalysis({ name, min_severity, query_identifier } = {}) {
  const requestedSlug = normalizeGeneratorSlug(name);
  const bridgeStatus = await queryCompanionBridge("/status").catch(() => null);
  const tabs = Array.isArray(bridgeStatus?.tabs) ? bridgeStatus.tabs : [];
  const matchedTab = requestedSlug
    ? tabs.find((t) => t.generator === requestedSlug)
    : !session?.page && tabs.length
      ? tabs[0]
      : null;

  if (matchedTab?.generator) {
    const liveSlug = matchedTab.generator;
    if (query_identifier) {
      const usageRes = await callBridgeTool("weld_find_usages", {
        name: query_identifier,
        tab: liveSlug,
      });
      if (usageRes && usageRes.ok !== false && !usageRes.error) {
        const hits = usageRes.hits || usageRes.matches || [];
        return {
          ok: true,
          mode: "usage",
          target: query_identifier,
          generator: liveSlug,
          source: `weld:${liveSlug}`,
          hits,
          count: hits.length,
        };
      }
    } else {
      const [findingsRes, outlineRes] = await Promise.all([
        callBridgeTool("weld_get_findings", {
          min_severity: min_severity || "info",
          tab: liveSlug,
        }),
        callBridgeTool("weld_get_outline", { tab: liveSlug }),
      ]);
      if (findingsRes && findingsRes.ok !== false && Array.isArray(findingsRes.findings)) {
        return {
          ok: true,
          mode: "analyze",
          generator: liveSlug,
          source: `weld:${liveSlug}`,
          stats: outlineRes?.stats,
          counts: findingsRes.counts,
          findings: findingsRes.findings,
          lists: outlineRes?.lists || [],
          functions: outlineRes?.functions || [],
          imports: outlineRes?.imports || [],
          distinctOutputs: outlineRes?.distinct_outputs || null,
        };
      }
    }
  }

  const { dsl, html, generator, source } = await resolveGeneratorSource(name);
  if (!dsl && !html) {
    return {
      ok: false,
      generator,
      source,
      error: `No source found for generator '${generator}'. Run perchance_pull or perchance_start first.`,
      userMessage:
        generator && generator !== "unknown"
          ? `No local copy of "${generator}" yet. Click Re-download & Check to fetch it from Perchance.org.`
          : "Enter a generator name or Perchance URL (e.g. rpglitchen) and click Check Code.",
    };
  }

  if (query_identifier) {
    const usages = Dev.findUsages(dsl, html, query_identifier);
    return {
      ok: true,
      mode: "usage",
      target: query_identifier,
      generator,
      source,
      hits: usages.hits,
      count: usages.hits.length,
    };
  }

  const res = Proj.analyze({ dsl, html, name: generator });
  let findings = res.findings || [];
  if (min_severity) {
    const rank = { error: 3, warn: 2, info: 1 };
    const min = rank[min_severity] || 1;
    findings = findings.filter((f) => (rank[f.severity] || 1) >= min);
  }
  return {
    ok: true,
    mode: "analyze",
    generator,
    source,
    stats: res.stats,
    counts: res.counts,
    findings,
    lists: res.lists,
    functions: res.functions,
    imports: res.imports,
    outputSpace: res.outputSpace,
  };
}

async function collectLogs({ clear = false, refresh = false } = {}) {
  if (!session.page) {
    return {
      ok: true,
      running: false,
      generator: null,
      syntaxErrors: [],
      pageErrors: [],
      recentConsoleLines: [],
      droppedConsole: 0,
      droppedErrors: 0,
    };
  }
  if (refresh) {
    await session.refresh().catch(() => {});
  }
  const errs = await session.errors({ clear });
  const cons = await session.console({ clear });
  return {
    ok: true,
    running: true,
    generator: session.generator || null,
    syntaxErrors: errs.syntaxErrors || [],
    pageErrors: errs.pageErrors || [],
    recentConsoleLines: cons.console || [],
    droppedConsole: cons.droppedConsole || 0,
    droppedErrors: errs.droppedErrors || 0,
  };
}

function inspectBundlePreflight(file = "dist/index.html") {
  const isRelative = !path.isAbsolute(file);
  const resolvedPath = path.resolve(process.cwd(), file);
  const exists = fs.existsSync(resolvedPath);
  const bytes = exists ? fs.statSync(resolvedPath).size : 0;
  return {
    file,
    resolvedPath,
    exists,
    bytes,
    maxBytes: MAX_BUNDLE_BYTES,
    withinLimit: exists && bytes <= MAX_BUNDLE_BYTES,
    ...(!exists
      ? {
          userMessage: isRelative
            ? `Relative path "${file}" was not found in the plugin folder. Enter the full path to your project's built bundle (e.g. C:\\path\\to\\project\\dist\\index.html).`
            : `Bundle not found at "${resolvedPath}". Build your project first (e.g. npm run build).`,
        }
      : {}),
  };
}

const PANE = {
  type: "string",
  enum: ["model", "output"],
  description: "model = lists/DSL panel (main.pjs), output = HTML UI panel (index.html)",
};
const FRAME = {
  type: "string",
  enum: ["preview", "editor"],
  description: "preview = running generator iframe; editor = top-level editor chrome",
};

// ----------------------------- 17 Model Tools + 4 App-Only Tools -----------------------------
export const TOOLS = [
  // 0. Studio Entrypoint (aux_pane + global)
  {
    name: "perchance_studio",
    title: "Perchance Studio",
    description:
      "Open the interactive Perchance Studio UI (Companion Bridge tabs, Playwright session health, AST Analyzer, Logs, and Deploy Gate).",
    inputSchema: {
      type: "object",
      properties: {
        tab: {
          type: "string",
          enum: ["status", "analyze", "logs", "deploy"],
          description: "Initial Studio tab. Default 'status'",
        },
        generator: {
          type: "string",
          description: "Optional generator slug to inspect",
        },
        file: {
          type: "string",
          description: "Optional absolute path to a built single-file HTML bundle (e.g. C:/path/to/repo/dist/index.html)",
        },
      },
      required: [],
    },
    _meta: STUDIO_META,
  },

  // 1. Session Lifecycle
  {
    name: "perchance_start",
    title: "Start Live Editor Session",
    description:
      "Start the Perchance live editor session: launches Playwright Firefox/Chromium, handles Cloudflare auto-escalation, and navigates to the generator ready for live editing.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Generator name, e.g. 'minimal'" },
        collabKey: { type: "string", description: "Collab key from URL hash (#edit:collab=KEY)" },
        headed: { type: "boolean", description: "Show visible browser window. Default false" },
        engine: {
          type: "string",
          enum: ["firefox", "chromium"],
          description: "Browser engine. Default firefox (clears Cloudflare)",
        },
        width: { type: "integer", description: "Viewport width. Default 1500" },
        height: { type: "integer", description: "Viewport height. Default 950" },
        force: { type: "boolean", description: "Reload even if already open" },
      },
      required: ["name"],
    },
  },
  {
    name: "perchance_status",
    title: "Perchance Session & Bridge Status",
    description:
      "Report unified Playwright session health (save state, syntax errors, collab sync, engine) and live Companion Bridge browser tabs plus local mirrors.",
    inputSchema: { type: "object", properties: {}, required: [] },
    _meta: INLINE_UI_META,
  },
  {
    name: "perchance_stop",
    title: "Stop Live Editor Session",
    description: "Close the browser automation session.",
    inputSchema: { type: "object", properties: {}, required: [] },
  },

  // 2. Code Access & Mutation
  {
    name: "perchance_pull",
    title: "Pull Generator Mirror",
    description:
      "BROWSER-FREE code fetch. Fast public API fetch (~1.2s, no browser needed) saving main.pjs and index.html to plugin data mirrors for full-text search and AST analysis.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Generator name. Defaults to current session" },
        dir: {
          type: "string",
          description: "Optional output directory. Defaults to ${PLUGIN_DATA}/mirrors/<name>",
        },
      },
      required: [],
    },
  },
  {
    name: "perchance_read",
    title: "Read Live Editor Lines",
    description: "Read numbered lines (1-indexed) from the live editor (or grep regex pattern across panes).",
    inputSchema: {
      type: "object",
      properties: {
        pane: { ...PANE, description: "Default output (HTML)" },
        offset: { type: "integer", description: "First line (1-indexed). Default 1" },
        limit: { type: "integer", description: "Max lines. Default 2000" },
        pattern: { type: "string", description: "Optional regex search pattern to filter lines" },
        contextLines: { type: "integer", description: "Context lines around regex matches. Default 0" },
      },
      required: [],
    },
  },
  {
    name: "perchance_edit",
    title: "Edit Live Editor Pane",
    description:
      "Unified editor mutation. Overwrite an entire pane with 'content', or apply surgical find/replace hunks with 'changes' [{oldString, newString, replaceAll?, nth?}]. Settles Yjs sync automatically.",
    inputSchema: {
      type: "object",
      properties: {
        pane: { ...PANE, description: "Default output" },
        content: { type: "string", description: "Full document replacement text" },
        changes: {
          type: "array",
          description: "List of surgical search/replace modifications",
          items: {
            type: "object",
            properties: {
              pane: PANE,
              oldString: { type: "string", description: "Exact text to find" },
              newString: { type: "string", description: "Replacement text" },
              replaceAll: { type: "boolean", description: "Replace all matches. Default false" },
              nth: { type: "integer", description: "Replace specific 1-indexed match" },
            },
            required: ["oldString", "newString"],
          },
        },
        settle: { type: "boolean", description: "Settle Yjs sync after edit. Default true" },
      },
      required: [],
    },
  },

  // 3. Virtual Store File Management
  {
    name: "perchance_files",
    title: "Manage Virtual Store Files",
    description:
      "Unified management of the generator's virtual src/ file store. Actions: 'list' (all files & sizes), 'read' (fetch file contents), 'write' (upload via local path/url/content), 'delete' (remove file).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "read", "write", "delete"],
          description: "Action to perform",
        },
        path: { type: "string", description: "File path in virtual store (e.g. README.md or images/hero.png)" },
        content: { type: "string", description: "Inline text content for small file writes" },
        filePath: { type: "string", description: "Server-side absolute path for byte-exact upload" },
        url: { type: "string", description: "HTTPS URL to fetch server-side" },
        overwrite: { type: "boolean", description: "Replace existing file. Default false" },
      },
      required: ["action"],
    },
  },

  // 4. Testing & UI Interaction
  {
    name: "perchance_refresh",
    title: "Reload Preview Iframe",
    description:
      "Hard-reload the live preview iframe and report immediate errors, console output, and load state.",
    inputSchema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "perchance_snapshot",
    title: "Snapshot Preview Elements",
    description:
      "Text-first DOM testing: lists visible interactive elements (buttons, inputs, links) in the preview with ready-to-use CSS selectors.",
    inputSchema: {
      type: "object",
      properties: {
        filter: { type: "string", description: "Filter elements by tag or text label" },
        limit: { type: "integer", description: "Max elements. Default 250" },
      },
      required: [],
    },
  },
  {
    name: "perchance_interact",
    title: "Interact With Live UI",
    description:
      "Execute interactive UI actions in the live preview: click an element, type text, wait for selectors, press keys, or take a screenshot.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["click", "type", "wait", "press", "screenshot"],
          description: "Action to execute",
        },
        selector: { type: "string", description: "CSS selector or 'text=Visible Label'" },
        text: { type: "string", description: "Text to type or visible text to wait for" },
        key: { type: "string", description: "Key name to press (Enter, Tab, Escape)" },
        submit: { type: "boolean", description: "Press Enter after typing. Default false" },
        gone: { type: "boolean", description: "For 'wait': wait for element to disappear" },
        screenshotPath: { type: "string", description: "Output path for screenshot" },
        frame: { ...FRAME, description: "Default preview" },
        timeout: { type: "integer", description: "Timeout in ms. Default 15000" },
      },
      required: ["action"],
    },
  },
  {
    name: "perchance_evaluate",
    title: "Evaluate JavaScript",
    description:
      "Evaluate a JavaScript expression in the running generator ('preview') or editor page ('editor') and return the result.",
    inputSchema: {
      type: "object",
      properties: {
        js: { type: "string", description: "JavaScript expression to evaluate" },
        frame: { ...FRAME, description: "Default preview" },
      },
      required: ["js"],
    },
  },
  {
    name: "perchance_ai",
    title: "Chat With Perchance AI Helper",
    description:
      "Send prompts to Perchance's built-in AI coding assistant sidebar in #edit, read its replies/tool steps, check status, or stop a running task.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["send", "read", "status", "stop"],
          description: "Action: 'send' (prompt + wait for reply), 'read' (recent messages), 'status' (open/busy/lastReply), 'stop' (abort current task). Default 'send'",
        },
        message: { type: "string", description: "Prompt to send (for action: 'send')" },
        newChat: { type: "boolean", description: "Start a fresh AI helper chat before sending. Default false" },
        timeout: { type: "integer", description: "Max wait in ms for reply. Default 90000" },
        limit: { type: "integer", description: "Max recent messages to return for 'read'. Default 10" },
      },
      required: [],
    },
  },

  // 5. Diagnostics & Logging
  {
    name: "perchance_logs",
    title: "Perchance Logs & Errors",
    description:
      "Unified diagnostic triage: retrieve editor syntax errors, captured runtime errors, and console output. Pass clear:true to reset buffers.",
    inputSchema: {
      type: "object",
      properties: {
        clear: { type: "boolean", description: "Clear buffers after reading. Default false" },
      },
      required: [],
    },
    _meta: INLINE_UI_META,
  },

  // 6. Static Analysis & Grammar
  {
    name: "perchance_get_primer",
    title: "Get Perchance DSL Primer",
    description:
      "Authoritative Perchance grammar, syntax rules, evaluation semantics, and bug pitfalls from Weld Core. Read before authoring Perchance DSL.",
    inputSchema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "perchance_analyze",
    title: "AST Static Analyzer",
    description:
      "Deep static analysis, usage search, and variety statistics (finds undefined names, silent no-op blocks, re-randomizing stored selections, and duplicate IDs).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Generator name. Defaults to current session or mirror" },
        min_severity: {
          type: "string",
          enum: ["error", "warn", "info"],
          description: "Minimum finding severity",
        },
        query_identifier: {
          type: "string",
          description: "Search for all definitions and references of a specific list/function",
        },
      },
      required: [],
    },
    _meta: INLINE_UI_META,
  },

  // 7. Companion Sidecar Operations
  {
    name: "perchance_swarm",
    title: "Companion Bridge Actions",
    description:
      "Interact directly with your live browser tab via the Companion Bridge. Actions: 'read_source', 'propose_edit' (visual diff in Weld drawer), 'proposal_status', 'sample' (reroll variety stats), 'findings' (live unsaved diagnostics), 'outline' (lists/functions/distinct outputs), 'find_usages' (cross-panel references), 'search' (text search), 'imports' (import tree & sizes), 'html_map' (DOM IDs, functions, root.* calls, storage keys, hosts).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "read_source",
            "propose_edit",
            "proposal_status",
            "sample",
            "findings",
            "outline",
            "find_usages",
            "search",
            "imports",
            "html_map",
          ],
          description: "Bridge action to execute in live tab",
        },
        tab: { type: "string", description: "Generator slug (defaults to first active tab)" },
        pane: {
          type: "string",
          enum: ["dsl", "html", "both"],
          description: "Target editor pane ('dsl', 'html', or 'both')",
        },
        query: {
          type: "string",
          description: "Identifier name (for 'find_usages') or search text (for 'search')",
        },
        min_severity: {
          type: "string",
          enum: ["error", "warn", "info"],
          description: "Minimum severity for 'findings' (default 'warn')",
        },
        edits: {
          type: "array",
          description: "Line-based replacements for proposal: [{start_line, end_line, text}]",
          items: {
            type: "object",
            properties: {
              start_line: { type: "integer" },
              end_line: { type: "integer" },
              text: { type: "string" },
            },
            required: ["start_line", "end_line", "text"],
          },
        },
        new_text: { type: "string", description: "Complete pane text replacement for proposal" },
        note: { type: "string", description: "Explanation message displayed in the Weld drawer diff preview" },
        proposal_id: { type: "string", description: "Proposal ID to check (for 'proposal_status')" },
        start_line: { type: "integer", description: "Start line for 'read_source'" },
        end_line: { type: "integer", description: "End line for 'read_source'" },
        sample_count: { type: "integer", description: "Number of rerolls for 'sample' (5-100)" },
      },
      required: ["action"],
    },
  },

  // 8. Deployment Gate & Automation
  {
    name: "perchance_deploy",
    title: "Deploy Single-File Bundle",
    description:
      "Deploy a single-file bundle or HTML file directly into a Perchance generator's output pane with automated Yjs settle verification. Uses companion browser tab if connected, otherwise headless Playwright.",
    inputSchema: {
      type: "object",
      properties: {
        file: {
          type: "string",
          description: "Path to bundle file, e.g. 'dist/index.html'. Defaults to dist/index.html",
        },
        name: {
          type: "string",
          description: "Target generator name. Optional, defaults to PERCHANCE_URL or current session",
        },
        collabKey: {
          type: "string",
          description: "Collab key. Optional, defaults to PERCHANCE_KEY or hash in PERCHANCE_URL",
        },
        pane: {
          type: "string",
          enum: ["output", "model"],
          description: "Target pane. Default 'output'",
        },
        forcePlaywright: {
          type: "boolean",
          description: "Bypass companion bridge and force headless Playwright session. Default false",
        },
      },
      required: [],
    },
    _meta: INLINE_UI_META,
  },

  // 9. App-Only Helper Tools (visibility: ["app"])
  {
    name: "perchance_app_state",
    title: "Studio State Refresh",
    description: "App-only: fetch full Bridge status, Playwright session state, and local mirror inventory.",
    inputSchema: { type: "object", properties: {}, required: [] },
    _meta: APP_ONLY_META,
  },
  {
    name: "perchance_app_analyze",
    title: "Studio AST Analysis",
    description: "App-only: optionally pull a generator mirror and run AST static analysis or identifier usage search.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Generator slug" },
        pull: { type: "boolean", description: "Pull fresh mirror before analyzing" },
        min_severity: { type: "string", enum: ["error", "warn", "info"] },
        query_identifier: { type: "string" },
      },
      required: [],
    },
    _meta: APP_ONLY_META,
  },
  {
    name: "perchance_app_logs",
    title: "Studio Logs & Reload",
    description: "App-only: optionally hard-reload preview, then read or clear syntax/page/console logs.",
    inputSchema: {
      type: "object",
      properties: {
        clear: { type: "boolean" },
        refresh: { type: "boolean" },
      },
      required: [],
    },
    _meta: APP_ONLY_META,
  },
  {
    name: "perchance_app_deploy_preflight",
    title: "Studio Deploy Preflight",
    description: "App-only: inspect bundle size against the 4.00 MB limit and optionally execute deployBundle.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string" },
        name: { type: "string" },
        collabKey: { type: "string" },
        pane: { type: "string", enum: ["output", "model"] },
        execute: { type: "boolean" },
        forcePlaywright: { type: "boolean" },
      },
      required: [],
    },
    _meta: APP_ONLY_META,
  },
  {
    name: "perchance_app_weld",
    title: "Studio Live Weld Action",
    description: "App-only: run live Weld Companion tab inspection (html_map, outline, imports, sample, search).",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["html_map", "outline", "imports", "sample", "search"],
        },
        tab: { type: "string" },
        query: { type: "string" },
        sample_count: { type: "integer" },
      },
      required: ["action"],
    },
    _meta: APP_ONLY_META,
  },
];

// ----------------------------- Dispatch Implementation -----------------------------
export const DISPATCH = {
  // Studio Entrypoint
  perchance_studio: async (a = {}) => {
    const snap = await collectStatusSnapshot();
    const target = normalizeGeneratorSlug(a.generator) || snap.session?.generator || snap.mirrors?.[0]?.name;
    let analysis = null;
    if (target) {
      const res = await runAnalysis({ name: target }).catch(() => null);
      if (res && res.ok) analysis = res;
    }
    const view = a.tab || "status";
    const preflight = a.file ? inspectBundlePreflight(a.file) : undefined;
    return {
      ok: true,
      view,
      generator: target || null,
      bridgeConnected: !!snap.bridge?.connected,
      tabCount: snap.bridge?.tabs?.length || 0,
      mirrorCount: snap.mirrors.length,
      _structuredContent: {
        view,
        mode: "studio",
        generator: target || null,
        ...snap,
        analysis,
        ...(preflight ? { preflight } : {}),
      },
    };
  },

  // Deployment
  perchance_deploy: async (a = {}) => {
    const res = await deployBundle(a);
    return {
      ...res,
      _structuredContent: {
        view: "deploy",
        mode: "inline",
        deploy: res,
        preflight: inspectBundlePreflight(a.file || "dist/index.html"),
      },
    };
  },

  // Session
  perchance_start: (a = {}) => session.start({ ...a, name: normalizeGeneratorSlug(a.name) || a.name }),
  perchance_status: async () => {
    const snap = await collectStatusSnapshot();
    return {
      ok: true,
      ...snap,
      _structuredContent: {
        view: "status",
        mode: "inline",
        ...snap,
      },
    };
  },
  perchance_stop: () => session.stop(),

  // Code Access
  perchance_pull: async (a = {}) => {
    const name = normalizeGeneratorSlug(a.name) || (session && session.generator);
    const dir = a.dir || (name ? path.join(getMirrorRoot(), name) : undefined);
    return await session.pull({ ...a, ...(name ? { name } : {}), ...(dir ? { dir } : {}) });
  },
  perchance_read: async (a) => {
    if (a && a.pattern) {
      return await session.grep({
        pane: a.pane,
        pattern: a.pattern,
        contextLines: a.contextLines || 0,
        limit: a.limit || 200,
      });
    }
    return await session.read(a || {});
  },

  // Unified Edit
  perchance_edit: async (a) => {
    if (a && a.content !== undefined) {
      return await session.write({
        pane: a.pane || "output",
        content: a.content,
        settle: a.settle !== false,
      });
    }
    if (a && a.changes && Array.isArray(a.changes)) {
      return await session.patch({
        changes: a.changes,
        settle: a.settle !== false,
      });
    }
    return {
      ok: false,
      error: "Provide either 'content' (full document replacement) or 'changes' (array of surgical find/replace hunks).",
    };
  },

  // Unified Virtual Store (src/)
  perchance_files: async (a) => {
    if (!a || !a.action) return { ok: false, error: "Missing 'action' parameter (list, read, write, delete)." };
    switch (a.action) {
      case "list":
        return await session.listSrc();
      case "read":
        if (!a.path) return { ok: false, error: "Missing 'path' parameter for read." };
        return await session.src(a.path);
      case "write":
        if (!a.path) return { ok: false, error: "Missing 'path' parameter for write." };
        return await session.uploadSrc({
          name: a.path,
          content: a.content,
          filePath: a.filePath,
          url: a.url,
          overwrite: !!a.overwrite,
        });
      case "delete":
        if (!a.path) return { ok: false, error: "Missing 'path' parameter for delete." };
        return await session.deleteSrc({ path: a.path });
      default:
        return { ok: false, error: `Unknown action: ${a.action}` };
    }
  },

  // Testing & UI Interaction
  perchance_refresh: () => session.refresh(),
  perchance_snapshot: (a) => session.snapshot(a || {}),
  perchance_evaluate: (a) => session.eval(a),
  perchance_ai: (a = {}) => session.aiChat(a),
  perchance_interact: async (a) => {
    if (!a || !a.action) return { ok: false, error: "Missing 'action' parameter." };
    switch (a.action) {
      case "click":
        return await session.click({ selector: a.selector, frame: a.frame, timeout: a.timeout });
      case "type":
        return await session.type({
          selector: a.selector,
          text: a.text,
          submit: !!a.submit,
          frame: a.frame,
          timeout: a.timeout,
        });
      case "wait":
        return await session.wait({
          selector: a.selector,
          text: a.text,
          gone: !!a.gone,
          frame: a.frame,
          timeout: a.timeout,
        });
      case "press":
        return await session.press({ key: a.key, frame: a.frame });
      case "screenshot":
        return await session.shot({
          what: a.frame === "editor" ? "editor" : "preview",
          path: a.screenshotPath,
        });
      default:
        return { ok: false, error: `Unknown action: ${a.action}` };
    }
  },

  // Unified Logs & Errors
  perchance_logs: async (a = {}) => {
    const logs = await collectLogs({ clear: !!a.clear });
    return {
      ...logs,
      _structuredContent: {
        view: "logs",
        mode: "inline",
        logs,
      },
    };
  },

  // Static Analysis & Grammar
  perchance_get_primer: () => ({ ok: true, primer: Dev.PRIMER }),
  perchance_analyze: async (a = {}) => {
    const res = await runAnalysis(a);
    return {
      ...res,
      _structuredContent: {
        view: "analyze",
        mode: "inline",
        analysis: res,
      },
    };
  },

  // Companion Sidecar Bridge Operations
  perchance_swarm: async (a) => {
    if (!a || !a.action) {
      return {
        ok: false,
        error: "Missing 'action' parameter (read_source, propose_edit, proposal_status, sample).",
      };
    }
    switch (a.action) {
      case "read_source":
        return await callBridgeTool("weld_get_source", {
          pane: a.pane || "dsl",
          start_line: a.start_line || 1,
          end_line: a.end_line || 400,
          tab: a.tab,
        });
      case "propose_edit":
        return await callBridgeTool("weld_propose_edit", {
          pane: a.pane || "dsl",
          edits: a.edits,
          new_text: a.new_text,
          note: a.note || "Antigravity Swarm proposal",
          tab: a.tab,
        });
      case "proposal_status":
        if (!a.proposal_id) return { ok: false, error: "Missing 'proposal_id' parameter." };
        return await callBridgeTool("weld_proposal_status", { id: a.proposal_id });
      case "sample":
        return await callBridgeTool("weld_sample", {
          count: a.sample_count || 15,
          tab: a.tab,
        });
      case "findings":
        return await callBridgeTool("weld_get_findings", {
          min_severity: a.min_severity || "warn",
          tab: a.tab,
        });
      case "outline":
        return await callBridgeTool("weld_get_outline", { tab: a.tab });
      case "find_usages":
        if (!a.query) return { ok: false, error: "Missing 'query' parameter for find_usages." };
        return await callBridgeTool("weld_find_usages", { name: a.query, tab: a.tab });
      case "search":
        if (!a.query) return { ok: false, error: "Missing 'query' parameter for search." };
        return await callBridgeTool("weld_search", {
          query: a.query,
          pane: a.pane,
          tab: a.tab,
        });
      case "imports":
        return await callBridgeTool("weld_get_imports", { tab: a.tab });
      case "html_map":
        return await callBridgeTool("weld_get_html_map", { tab: a.tab });
      default:
        return { ok: false, error: `Unknown swarm action: ${a.action}` };
    }
  },

  // App-Only Tools
  perchance_app_state: async () => {
    const snap = await collectStatusSnapshot();
    return { ok: true, ...snap };
  },
  perchance_app_analyze: async (a = {}) => {
    const slug = normalizeGeneratorSlug(a.name);
    if (slug) {
      const mirrorDir = path.join(getMirrorRoot(), slug);
      const hasMirror =
        fs.existsSync(path.join(mirrorDir, "main.pjs")) ||
        fs.existsSync(path.join(mirrorDir, "index.html"));
      if (a.pull || !hasMirror) {
        try {
          await Promise.resolve(session.pull({ name: slug, dir: mirrorDir }));
        } catch (pullErr) {
          if (!hasMirror) {
            return {
              ok: false,
              generator: slug,
              error: String(pullErr?.message || pullErr),
              userMessage: `Could not download "${slug}" from Perchance.org. Check that the generator name is spelled correctly and public.`,
            };
          }
        }
      }
    }
    return await runAnalysis({ ...a, name: slug || a.name });
  },
  perchance_app_logs: async (a = {}) => {
    return await collectLogs({ clear: !!a.clear, refresh: !!a.refresh });
  },
  perchance_app_deploy_preflight: async (a = {}) => {
    const file = a.file || "dist/index.html";
    const preflight = inspectBundlePreflight(file);
    const bridge = await queryCompanionBridge("/status");
    if (a.execute) {
      const deploy = await deployBundle({
        file,
        name: normalizeGeneratorSlug(a.name) || a.name,
        collabKey: a.collabKey,
        pane: a.pane,
        forcePlaywright: !!a.forcePlaywright,
      });
      return { ok: !!deploy.ok, preflight, bridge, deploy };
    }
    return { ok: true, preflight, bridge };
  },
  perchance_app_weld: async (a = {}) => {
    const res = await DISPATCH.perchance_swarm({
      action: a.action,
      tab: normalizeGeneratorSlug(a.tab) || a.tab,
      query: a.query,
      sample_count: a.sample_count,
    });
    if (res && res.ok === false) {
      return {
        ...res,
        userMessage: res.userMessage || res.error || "Live Weld tab action failed.",
      };
    }
    return { ok: true, action: a.action, tab: a.tab || null, result: res };
  },
};
