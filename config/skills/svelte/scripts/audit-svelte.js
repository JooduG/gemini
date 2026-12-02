#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT_DIR = process.cwd();
const SRC_DIR = path.join(ROOT_DIR, "src");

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

const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const GREEN = "\x1b[32m";
const RESET = "\x1b[0m";

const SVELTE_RULES = [
  {
    id: "SVELTE_LEGACY_PROPS",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /export\s+let\s+\w+/,
    message: "'export let' is legacy Svelte 4. Use '$props()'."
  },
  {
    id: "SVELTE_LEGACY_REACTIVE",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\$:/,
    message: "'$:' reactive declarations are legacy Svelte 4. Use '$derived' or '$effect'."
  },
  {
    id: "SVELTE_LEGACY_DISPATCHER",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /createEventDispatcher/,
    message: "'createEventDispatcher' is legacy Svelte 4. Use callback props."
  },
  {
    id: "SVELTE_LEGACY_SLOT",
    severity: "WARN",
    extensions: [".svelte"],
    regex: /<slot\b/,
    message: "'<slot>' is legacy Svelte 4. Prefer snippets ('{#snippet}' / '{@render}')."
  },
  {
    id: "SVELTE_BANNED_PROPS",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\$\$props|\$\$restProps/,
    message: "'$$props' / '$$restProps' are legacy Svelte 4. Destructure '$props()' instead."
  },
  {
    id: "SVELTE_LEGACY_EVENT",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\bon:[a-zA-Z0-9_]+=/,
    message: "'on:' event directive is legacy Svelte 4. Use standard 'on<event>' attributes."
  },
  {
    id: "SVELTE_LEGACY_COMPONENT",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /<svelte:component\b/,
    message: "'<svelte:component>' is unnecessary in Svelte 5. Render '<DynamicComponent />' directly."
  },
  {
    id: "SVELTE_LEGACY_SELF",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /<svelte:self\b/,
    message: "'<svelte:self>' is legacy Svelte 4. Import the component into itself instead."
  },
  {
    id: "SVELTE_LEGACY_ACTION",
    severity: "WARN",
    extensions: [".svelte"],
    regex: /\buse:[a-zA-Z0-9_]+/,
    message: "'use:action' is superseded by '{@attach ...}' in Svelte 5.29+ (or use 'fromAction')."
  },
  {
    id: "SVELTE_LEGACY_STORES",
    severity: "ERROR",
    extensions: [".svelte", ".svelte.js", ".svelte.ts"],
    regex: /(?<!\$)\b(writable|readable|derived)\(/,
    message: "Svelte 4 stores are redundant. Use '$state' / '$derived' classes or 'createContext'."
  }
];

let scanned = 0;
let violations = 0;
let hasErrors = false;

function getMatchingExtension(filePath) {
  if (filePath.endsWith(".svelte.js")) return ".svelte.js";
  if (filePath.endsWith(".svelte.ts")) return ".svelte.ts";
  if (filePath.endsWith(".svelte")) return ".svelte";
  return null;
}

function scan(dir) {
  if (!fs.existsSync(dir)) return;
  for (const item of fs.readdirSync(dir)) {
    const fullPath = path.join(dir, item);
    const relPath = path.relative(ROOT_DIR, fullPath).replace(/\\/g, "/");
    if (ig.ignores(relPath) || relPath.includes("node_modules") || relPath.includes(".git")) {
      continue;
    }

    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }

    if (stat.isDirectory()) {
      scan(fullPath);
    } else {
      const ext = getMatchingExtension(fullPath);
      if (ext) {
        scanned++;
        auditFile(fullPath, ext);
      }
    }
  }
}

function auditFile(filePath, ext) {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split("\n");
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, "/");
  if (relPath.includes("audit-") || relPath.includes(".bak.")) return;

  for (const rule of SVELTE_RULES) {
    if (!rule.extensions.includes(ext)) continue;
    lines.forEach((line, index) => {
      if (rule.regex.test(line)) {
        violations++;
        const color = rule.severity === "ERROR" ? RED : YELLOW;
        if (rule.severity === "ERROR") hasErrors = true;

        console.log(`${color}[${rule.severity}] ${rule.id} ${relPath}:${index + 1}${RESET}`);
        console.log(`  ${rule.message}`);
        console.log(`  Code: ${line.trim().substring(0, 100)}\n`);
      }
    });
  }
}

console.log("Svelte 5 Runes Audit");
scan(SRC_DIR);
console.log(`Scanned ${scanned} Svelte file(s) | Violations: ${violations}`);

if (hasErrors) {
  console.error(`${RED}Failed: Svelte 4 errors detected.${RESET}`);
  process.exit(1);
}
console.log(`${GREEN}Passed: zero blocking Svelte 4 errors.${RESET}`);
