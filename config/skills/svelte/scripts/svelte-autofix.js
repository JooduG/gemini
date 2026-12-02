#!/usr/bin/env node
/**
 * Svelte 5 Compliance & Autofix Harness
 *
 * Usage:
 *   node svelte-autofix.js [file-or-dir] [--async]
 *
 * Scans `.svelte` files (respecting `.gitignore`) and runs `@sveltejs/mcp svelte-autofixer`
 * using the exact Svelte version from `package.json`. Reports both `issues` and `suggestions`.
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";

const ROOT_DIR = process.cwd();
const args = process.argv.slice(2);
const useAsync = args.includes("--async");
const targetArg = args.find((arg) => !arg.startsWith("--"));

let ignoreFactory = null;
try {
  const localIgnorePath = path.join(ROOT_DIR, "node_modules", "ignore", "index.js");
  if (fs.existsSync(localIgnorePath)) {
    const imported = await import(pathToFileURL(localIgnorePath).href);
    ignoreFactory = imported.default || imported;
  }
} catch {
  // Fallback when `ignore` package is absent
}

const ig = ignoreFactory ? ignoreFactory() : { ignores: () => false, add: () => {} };
const gitignorePath = path.join(ROOT_DIR, ".gitignore");
if (fs.existsSync(gitignorePath)) {
  ig.add(fs.readFileSync(gitignorePath, "utf-8"));
}

/**
 * Resolves the Svelte version from workspace `package.json` (fallback: "5").
 * @returns {string}
 */
function detectSvelteVersion() {
  const pkgPath = path.join(ROOT_DIR, "package.json");
  if (!fs.existsSync(pkgPath)) return "5";
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    const raw = pkg.dependencies?.svelte || pkg.devDependencies?.svelte || "";
    const match = raw.match(/\d+\.\d+\.\d+/);
    return match ? match[0] : "5";
  } catch {
    return "5";
  }
}

/**
 * Recursively collects `.svelte` files under a file or directory.
 * @param {string} target
 * @returns {string[]}
 */
function collectSvelteFiles(target) {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    return target.endsWith(".svelte") ? [target] : [];
  }

  const results = [];
  for (const item of fs.readdirSync(target)) {
    const fullPath = path.join(target, item);
    const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, "/");
    if (ig.ignores(relPath) || relPath.includes("node_modules") || relPath.includes(".git")) {
      continue;
    }

    try {
      const childStat = fs.statSync(fullPath);
      if (childStat.isDirectory()) {
        results.push(...collectSvelteFiles(fullPath));
      } else if (fullPath.endsWith(".svelte")) {
        results.push(fullPath);
      }
    } catch {
      continue;
    }
  }
  return results;
}

/**
 * Extracts `{ issues, suggestions }` from CLI stdout, handling optional non-JSON prefix lines.
 * @param {string} raw
 * @returns {{ issues: unknown[], suggestions: unknown[] } | null}
 */
function parseAutofixerOutput(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const candidate = trimmed.slice(start, end + 1);
      try {
        return JSON.parse(candidate);
      } catch {
        // `@sveltejs/mcp` CLI prints Node `util.inspect` object literals (unquoted keys)
        try {
          return vm.runInNewContext(`(${candidate})`, {}, { timeout: 50 });
        } catch {
          return null;
        }
      }
    }
    return null;
  }
}

let filesToProcess = [];
if (targetArg && fs.existsSync(targetArg)) {
  filesToProcess = collectSvelteFiles(targetArg);
} else if (targetArg && targetArg.endsWith(".svelte")) {
  filesToProcess = [targetArg];
} else {
  filesToProcess = collectSvelteFiles(path.join(ROOT_DIR, "src"));
}

if (filesToProcess.length === 0) {
  console.log("No .svelte files found to verify.");
  process.exit(0);
}

const svelteVersion = detectSvelteVersion();
const asyncFlag = useAsync ? " --async" : "";
console.log(`Svelte Autofixer: scanning ${filesToProcess.length} file(s) (svelte=${svelteVersion}${useAsync ? ", async" : ""})`);

let filesWithIssues = 0;
let filesWithSuggestions = 0;
let errors = 0;

for (const file of filesToProcess) {
  const normalizedPath = file.replace(/\\/g, "/");
  try {
    const output = execSync(
      `npx @sveltejs/mcp svelte-autofixer "${normalizedPath}" --svelte-version ${svelteVersion}${asyncFlag}`,
      { encoding: "utf-8", timeout: 30000, stdio: ["pipe", "pipe", "pipe"] }
    );

    const parsed = parseAutofixerOutput(output);
    const issues = Array.isArray(parsed?.issues) ? parsed.issues : [];
    const suggestions = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];

    if (issues.length > 0 || suggestions.length > 0) {
      if (issues.length > 0) filesWithIssues++;
      if (suggestions.length > 0) filesWithSuggestions++;
      console.log(`\n[FINDINGS] ${normalizedPath} (issues: ${issues.length}, suggestions: ${suggestions.length})`);
      console.log(JSON.stringify({ issues, suggestions }, null, 2));
    } else if (!parsed && output.trim()) {
      console.log(`\n[RAW] ${normalizedPath}\n${output.trim()}`);
    }
  } catch (error) {
    console.error(`[ERROR] ${normalizedPath}: ${error.message}`);
    errors++;
  }
}

console.log(
  `\nSummary: ${filesToProcess.length} scanned | ${filesWithIssues} with issues | ${filesWithSuggestions} with suggestions | ${errors} execution errors.`
);

if (filesWithIssues > 0 || errors > 0) {
  process.exit(1);
}
