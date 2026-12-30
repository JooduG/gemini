#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectSvelteFiles, scanPath } from "./lib/rules-engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");

function printJson(obj, exitCode = 0) {
  process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
  process.exit(exitCode);
}

function usageError(message) {
  process.stderr.write(`Error: ${message}\n`);
  process.stderr.write("Usage: svelte-check.mjs <lint|autofix|scaffold|audit-config> [args]\n");
  process.exit(2);
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function detectWorkspaceInfo(rootDir) {
  const pkg = readJsonSafe(path.join(rootDir, "package.json")) || {};
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const rawSvelte = deps.svelte || "";
  const match = rawSvelte.match(/\d+\.\d+\.\d+/);
  const svelteVersion = match ? match[0] : "5";
  const hasTs = fs.existsSync(path.join(rootDir, "tsconfig.json")) || Boolean(deps.typescript);
  const hasBitsUi = Boolean(deps["bits-ui"]);
  const svelteCfgPath = path.join(rootDir, "svelte.config.js");
  const svelteCfgText = fs.existsSync(svelteCfgPath) ? fs.readFileSync(svelteCfgPath, "utf8") : "";
  const isSvelteKit = Boolean(deps["@sveltejs/kit"]) || svelteCfgText.includes("@sveltejs/kit");
  const runesEnabled = /runes\s*:\s*true/.test(svelteCfgText);
  const asyncEnabled = /async\s*:\s*true/.test(svelteCfgText);
  const hasEslint = fs.existsSync(path.join(rootDir, "eslint.config.js")) || fs.existsSync(path.join(rootDir, "eslint.config.mjs"));
  const hasStylelint =
    fs.existsSync(path.join(rootDir, "stylelint.config.cjs")) ||
    fs.existsSync(path.join(rootDir, "stylelint.config.js")) ||
    fs.existsSync(path.join(rootDir, ".stylelintrc.json"));

  return {
    svelteVersion,
    hasTs,
    hasBitsUi,
    isSvelteKit,
    runesEnabled,
    asyncEnabled,
    hasEslint,
    hasStylelint,
  };
}

function runLint(args) {
  const strict = args.includes("--strict");
  const target = args.find((a) => !a.startsWith("--"));
  if (!target) usageError("lint requires <path>");
  const resolved = path.resolve(target);
  if (!fs.existsSync(resolved)) usageError(`Path not found: ${resolved}`);

  const report = scanPath(resolved);
  const failed = report.errors > 0 || (strict && report.warnings > 0);
  printJson({ command: "lint", strict, ...report }, failed ? 1 : 0);
}

async function runAutofix(args) {
  const useAsync = args.includes("--async");
  const concIdx = args.indexOf("--concurrency");
  const concurrency = concIdx !== -1 && args[concIdx + 1] ? Math.max(1, Number(args[concIdx + 1]) || 4) : 4;
  const target = args.find((a, idx) => !a.startsWith("--") && (concIdx === -1 || idx !== concIdx + 1));
  if (!target) usageError("autofix requires <path>");
  const resolved = path.resolve(target);
  if (!fs.existsSync(resolved)) usageError(`Path not found: ${resolved}`);

  const files = collectSvelteFiles(resolved).filter((f) => f.endsWith(".svelte"));
  if (files.length === 0) {
    printJson({ command: "autofix", scanned: 0, issues: 0, suggestions: 0, files: [] }, 0);
  }

  const info = detectWorkspaceInfo(process.cwd());
  const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["-y", "@sveltejs/mcp"], {
    stdio: ["pipe", "pipe", "pipe"],
    shell: process.platform === "win32",
  });

  let nextId = 1;
  const pending = new Map();
  let buffer = "";

  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const msg = JSON.parse(trimmed);
        if (msg.id !== undefined && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || "MCP error"));
          else resolve(msg.result);
        }
      } catch {
        // Ignore non-JSON lines on stdout
      }
    }
  });

  function sendRpc(method, params) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  try {
    await sendRpc("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "svelte-check", version: "2.0.0" },
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

    const results = [];
    let totalIssues = 0;
    let totalSuggestions = 0;

    for (let i = 0; i < files.length; i += concurrency) {
      const batch = files.slice(i, i + concurrency);
      const batchOut = await Promise.all(
        batch.map(async (filePath) => {
          const code = fs.readFileSync(filePath, "utf8");
          const res = await sendRpc("tools/call", {
            name: "svelte-autofixer",
            arguments: {
              code,
              filename: filePath,
              desired_svelte_version: Number(info.svelteVersion.split(".")[0]) || 5,
              async: useAsync || info.asyncEnabled,
            },
          });
          const text = res?.content?.[0]?.text || "{}";
          let parsed = {};
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = { raw: text };
          }
          const issues = Array.isArray(parsed.issues) ? parsed.issues : [];
          const suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
          totalIssues += issues.length;
          totalSuggestions += suggestions.length;
          return { file: filePath.replace(/\\/g, "/"), issues, suggestions };
        })
      );
      results.push(...batchOut.filter((r) => r.issues.length > 0 || r.suggestions.length > 0));
    }

    child.kill();
    printJson(
      {
        command: "autofix",
        svelteVersion: info.svelteVersion,
        scanned: files.length,
        issues: totalIssues,
        suggestions: totalSuggestions,
        files: results,
      },
      totalIssues > 0 ? 1 : 0
    );
  } catch (err) {
    child.kill();
    process.stderr.write(`Autofix failed: ${err.message}\n`);
    process.exit(1);
  }
}

function runScaffold(args) {
  const kindIdx = args.indexOf("--kind");
  const outIdx = args.indexOf("--out");
  const kind = kindIdx !== -1 ? args[kindIdx + 1] : null;
  const outDir = outIdx !== -1 ? args[outIdx + 1] : null;
  const name = args.find((a, idx) => !a.startsWith("--") && idx !== kindIdx + 1 && idx !== outIdx + 1);

  const validKinds = new Set(["component", "store", "context", "dialog", "select", "portal"]);
  if (!name || !kind || !outDir || !validKinds.has(kind)) {
    usageError("scaffold requires <Name> --kind <component|store|context|dialog|select|portal> --out <dir>");
  }

  const info = detectWorkspaceInfo(process.cwd());
  const targetDir = path.resolve(outDir);
  fs.mkdirSync(targetDir, { recursive: true });

  const templateMap = {
    component: path.join(PLUGIN_ROOT, "skills/svelte-runes/assets/templates/Component.svelte"),
    store: path.join(PLUGIN_ROOT, "skills/svelte-runes/assets/templates/store.svelte.ts"),
    context: path.join(PLUGIN_ROOT, "skills/svelte-runes/assets/templates/context.svelte.ts"),
    dialog: path.join(PLUGIN_ROOT, "skills/svelte-ui-craft/assets/templates/BitsDialog.svelte"),
    select: path.join(PLUGIN_ROOT, "skills/svelte-ui-craft/assets/templates/BitsSelect.svelte"),
    portal: path.join(PLUGIN_ROOT, "skills/svelte-ui-craft/assets/templates/Portal.svelte"),
  };

  const ext = kind === "store" || kind === "context" ? (info.hasTs ? ".svelte.ts" : ".svelte.js") : ".svelte";
  const destPath = path.join(targetDir, `${name}${ext}`);
  const content = fs.readFileSync(templateMap[kind], "utf8");
  fs.writeFileSync(destPath, content, "utf8");

  printJson(
    {
      command: "scaffold",
      created: destPath.replace(/\\/g, "/"),
      kind,
      language: info.hasTs ? "typescript" : "javascript",
      isSvelteKit: info.isSvelteKit,
      hasBitsUi: info.hasBitsUi,
    },
    0
  );
}

function runAuditConfig(args) {
  const target = args.find((a) => !a.startsWith("--")) || process.cwd();
  const resolved = path.resolve(target);
  if (!fs.existsSync(resolved)) usageError(`Workspace not found: ${resolved}`);

  const info = detectWorkspaceInfo(resolved);
  const recommendations = [];
  if (!info.runesEnabled) recommendations.push("Set `compilerOptions: { runes: true }` in svelte.config.js.");
  if (!info.hasEslint) recommendations.push("Add eslint.config.js with `eslint-plugin-svelte` + `svelte-eslint-parser`.");
  if (!info.hasStylelint) recommendations.push("Add stylelint.config.cjs with `stylelint-config-html/svelte`.");

  printJson({ command: "audit-config", workspace: resolved.replace(/\\/g, "/"), ...info, recommendations }, 0);
}

const [subcommand, ...rest] = process.argv.slice(2);
if (!subcommand) usageError("Missing subcommand");

if (subcommand === "lint") runLint(rest);
else if (subcommand === "autofix") await runAutofix(rest);
else if (subcommand === "scaffold") runScaffold(rest);
else if (subcommand === "audit-config") runAuditConfig(rest);
else usageError(`Unknown subcommand: ${subcommand}`);
