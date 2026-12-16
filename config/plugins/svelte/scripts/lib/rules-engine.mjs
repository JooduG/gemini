import fs from "node:fs";
import path from "node:path";

export const SVELTE_RULES = [
  {
    id: "SVELTE_LEGACY_PROPS",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\bexport\s+let\s+\w+/,
    message: "'export let' is legacy Svelte 4.",
    remediation: "Use destructured `$props()`.",
  },
  {
    id: "SVELTE_LEGACY_REACTIVE",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /^\s*\$:/,
    message: "'$:' reactive declarations are legacy Svelte 4.",
    remediation: "Use `$derived(...)` or `$effect(...)`.",
  },
  {
    id: "SVELTE_LEGACY_DISPATCHER",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\bcreateEventDispatcher\b/,
    message: "'createEventDispatcher' is legacy Svelte 4.",
    remediation: "Use callback props via `$props()`.",
  },
  {
    id: "SVELTE_LEGACY_SLOT",
    severity: "WARN",
    extensions: [".svelte"],
    regex: /<slot\b/,
    message: "'<slot>' is legacy Svelte 4.",
    remediation: "Use `{#snippet}` and `{@render}`.",
  },
  {
    id: "SVELTE_BANNED_PROPS",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\$\$props\b|\$\$restProps\b/,
    message: "'$$props' / '$$restProps' are legacy Svelte 4.",
    remediation: "Use `let { ...rest } = $props()`.",
  },
  {
    id: "SVELTE_LEGACY_EVENT",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\bon:[a-zA-Z0-9_]+=/,
    message: "'on:' event directive is legacy Svelte 4.",
    remediation: "Use standard `on<event>` attributes.",
  },
  {
    id: "SVELTE_LEGACY_COMPONENT",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /<svelte:component\b/,
    message: "'<svelte:component>' is unnecessary in Svelte 5.",
    remediation: "Render `<DynamicComponent />` directly.",
  },
  {
    id: "SVELTE_LEGACY_SELF",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /<svelte:self\b/,
    message: "'<svelte:self>' is legacy Svelte 4.",
    remediation: "Import the component into itself.",
  },
  {
    id: "SVELTE_LEGACY_ACTION",
    severity: "WARN",
    extensions: [".svelte"],
    regex: /\buse:[a-zA-Z0-9_]+/,
    message: "'use:action' is superseded by `{@attach ...}` in Svelte 5.29+.",
    remediation: "Use `{@attach ...}` or `fromAction()`.",
  },
  {
    id: "SVELTE_LEGACY_STORES",
    severity: "ERROR",
    extensions: [".svelte", ".svelte.ts", ".svelte.js"],
    regex: /(?<!\$)\b(?:writable|readable|derived)\s*\(/,
    message: "Svelte 4 stores are redundant in Svelte 5.",
    remediation: "Use `$state` / `$derived` classes or `createContext`.",
  },
  {
    id: "SVELTE_LEGACY_SLOTS",
    severity: "ERROR",
    extensions: [".svelte"],
    regex: /\$\$slots\b|<svelte:fragment\b/,
    message: "'$$slots' and '<svelte:fragment>' are legacy Svelte 4.",
    remediation: "Use `{#snippet}` props and `{@render}`.",
  },
  {
    id: "SVELTE_LEGACY_CLASS_DIR",
    severity: "WARN",
    extensions: [".svelte"],
    regex: /\bclass:[a-zA-Z0-9_-]+=/,
    message: "'class:' directive is superseded in Svelte 5.",
    remediation: "Use native `class={{ name: cond }}`.",
  },
  {
    id: "SVELTE_EFFECT_BROWSER_GUARD",
    severity: "ERROR",
    extensions: [".svelte", ".svelte.ts", ".svelte.js"],
    multiline: true,
    regex: /\$effect(?:\.pre)?\s*\([\s\S]{0,200}?\bif\s*\(\s*browser\b/g,
    message: "`if (browser)` inside `$effect` is redundant dead code.",
    remediation: "Remove `if (browser)` because `$effect` never runs during SSR.",
  },
  {
    id: "SVELTE_STATE_NATIVE_COLLECTION",
    severity: "ERROR",
    extensions: [".svelte", ".svelte.ts", ".svelte.js"],
    regex: /\$state(?:\.raw)?\s*\(\s*new\s+(?:Map|Set)\b/,
    message: "Native `Map`/`Set` inside `$state()` is not deeply reactive.",
    remediation: "Use `SvelteMap` or `SvelteSet` from `svelte/reactivity`.",
  },
  {
    id: "SVELTE_CN_CLSX",
    severity: "WARN",
    extensions: [".svelte"],
    regex: /\bimport\b[^\n]*\b(?:clsx|cn)\b|\b(?:clsx|cn)\s*\(/,
    message: "`clsx`/`cn()` is unnecessary in Svelte 5 templates.",
    remediation: "Use native `class={['base', cond && 'mod']}` or `class={{ ... }}`.",
  },
];

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".svelte-kit", ".cache", "tmp"]);

export function getSvelteExtension(filePath) {
  if (filePath.endsWith(".svelte.ts")) return ".svelte.ts";
  if (filePath.endsWith(".svelte.js")) return ".svelte.js";
  if (filePath.endsWith(".svelte")) return ".svelte";
  return null;
}

function maskPreservingNewlines(text) {
  return text.replace(/[^\n]/g, " ");
}

function stripJsCommentsAndStrings(code) {
  let out = "";
  let i = 0;
  const len = code.length;
  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];
    if (ch === "/" && next === "/") {
      const end = code.indexOf("\n", i);
      if (end === -1) {
        out += maskPreservingNewlines(code.slice(i));
        break;
      }
      out += maskPreservingNewlines(code.slice(i, end));
      i = end;
    } else if (ch === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      const sliceEnd = end === -1 ? len : end + 2;
      out += maskPreservingNewlines(code.slice(i, sliceEnd));
      i = sliceEnd;
    } else if (ch === "'" || ch === '"') {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (code[j] === "\\") {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      out += maskPreservingNewlines(code.slice(i, j));
      i = j;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

export function stripCommentsAndStrings(source, ext) {
  if (ext === ".svelte.ts" || ext === ".svelte.js") {
    return stripJsCommentsAndStrings(source);
  }
  let cleaned = source.replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines);
  cleaned = cleaned.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, open, body, close) => {
    return `${open}${stripJsCommentsAndStrings(body)}${close}`;
  });
  return cleaned;
}

export function scanSource(source, filePath) {
  const ext = getSvelteExtension(filePath);
  if (!ext) return [];
  const cleaned = stripCommentsAndStrings(source, ext);
  const lines = cleaned.split("\n");
  const findings = [];

  for (const rule of SVELTE_RULES) {
    if (!rule.extensions.includes(ext)) continue;
    if (rule.multiline) {
      const re = new RegExp(rule.regex.source, rule.regex.flags);
      let match;
      while ((match = re.exec(cleaned)) !== null) {
        const line = cleaned.slice(0, match.index).split("\n").length;
        findings.push({
          id: rule.id,
          severity: rule.severity,
          line,
          message: rule.message,
          remediation: rule.remediation,
        });
      }
    } else {
      for (let idx = 0; idx < lines.length; idx++) {
        if (rule.regex.test(lines[idx])) {
          findings.push({
            id: rule.id,
            severity: rule.severity,
            line: idx + 1,
            message: rule.message,
            remediation: rule.remediation,
          });
        }
      }
    }
  }
  return findings;
}

export function collectSvelteFiles(targetPath) {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    return getSvelteExtension(targetPath) ? [targetPath] : [];
  }
  const results = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSvelteFiles(fullPath));
    } else if (entry.isFile() && getSvelteExtension(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

export function scanPath(targetPath) {
  const files = collectSvelteFiles(targetPath);
  let errors = 0;
  let warnings = 0;
  const results = [];

  for (const filePath of files) {
    const source = fs.readFileSync(filePath, "utf8");
    const findings = scanSource(source, filePath);
    if (findings.length > 0) {
      for (const f of findings) {
        if (f.severity === "ERROR") errors += 1;
        else warnings += 1;
      }
      results.push({ file: filePath.replace(/\\/g, "/"), findings });
    }
  }
  return { scanned: files.length, errors, warnings, files: results };
}
