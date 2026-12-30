#!/usr/bin/env node
/**
 * Generic static UI/motion/typography anti-pattern scanner (zero external dependencies).
 *
 * Usage:
 *   node audit-design.js [dir] [--config path/to/audit-design.config.json] [--json] [--help]
 *
 * Optional config JSON keys:
 *   - source_dirs: string[] (default: ["src"])
 *   - extensions: string[]  (default: [".css", ".scss", ".html", ".svelte", ".vue", ".jsx", ".tsx"])
 *   - ignore_dirs: string[] (default: ["node_modules", "dist", "build", ".git", "scratch"])
 *   - rules: Record<string, boolean> (set rule id to false to disable)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_CONFIG = Object.freeze({
  source_dirs: ["src"],
  extensions: [".css", ".scss", ".html", ".svelte", ".vue", ".jsx", ".tsx"],
  ignore_dirs: ["node_modules", "dist", "build", ".git", "scratch"],
  rules: {},
});

const RULES = Object.freeze([
  {
    id: "MOTION_TRANSITION_ALL",
    severity: "warn",
    pattern: /\btransition-all\b|transition\s*:\s*all\b/,
    message: "Avoid transition-all; specify exact animated properties (e.g., opacity, transform, scale).",
  },
  {
    id: "MOTION_SCALE_ZERO",
    severity: "warn",
    pattern: /\bscale-0\b/,
    message: "Avoid scale-0 on UI overlays; prefer starting at scale-95.",
  },
  {
    id: "MOTION_LAYOUT_PROPS",
    severity: "warn",
    pattern: /transition(?:-property)?\s*:\s*[^;\n]*\b(width|height|top|left|right|bottom|margin|padding)\b/,
    message: "Avoid transitioning layout box-model properties; animate transform/scale/opacity instead.",
  },
  {
    id: "MOTION_EASE_IN",
    severity: "warn",
    pattern: /\bease-in\b(?!-out)/,
    message: "Avoid ease-in on UI controls; prefer faster exit durations with ease-out.",
  },
  {
    id: "THEME_HOVER_TRANSFORM",
    severity: "error",
    pattern: /:hover[^{]*\{[^}]*transform\s*:/,
    message: "Avoid hover transform rules in theme CSS; use subtle surface/border/opacity feedback.",
  },
  {
    id: "SUB_16PX_FONT",
    severity: "warn",
    pattern: /font-size\s*:\s*(?:0?\.\d+rem|(?:[0-9]|1[0-5])(?:\.\d+)?px)\b/,
    message: "UI font-size below 1rem (16px) floor detected.",
  },
]);

function print_help() {
  console.log(`Usage: node audit-design.js [dir] [--config <file>] [--json] [--help]

Rules:
${RULES.map((r) => `  - ${r.id} (${r.severity}): ${r.message}`).join("\n")}`);
}

function load_config(root_dir, explicit_config_path) {
  const candidates = explicit_config_path ? [path.resolve(explicit_config_path)] : [path.join(root_dir, "audit-design.config.json")];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
      return {
        source_dirs: Array.isArray(parsed.source_dirs) ? parsed.source_dirs : DEFAULT_CONFIG.source_dirs,
        extensions: Array.isArray(parsed.extensions) ? parsed.extensions : DEFAULT_CONFIG.extensions,
        ignore_dirs: Array.isArray(parsed.ignore_dirs) ? parsed.ignore_dirs : DEFAULT_CONFIG.ignore_dirs,
        rules: parsed.rules && typeof parsed.rules === "object" ? parsed.rules : {},
      };
    }
  }
  return { ...DEFAULT_CONFIG };
}

function walk_files(dir, extensions, ignore_set, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignore_set.has(entry.name)) {
        walk_files(path.join(dir, entry.name), extensions, ignore_set, out);
      }
    } else if (extensions.includes(path.extname(entry.name))) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

function scan_file(file_path, root_dir, active_rules) {
  const content = fs.readFileSync(file_path, "utf8");
  const lines = content.split(/\r?\n/);
  const rel = path.relative(root_dir, file_path).replace(/\\/g, "/");
  const findings = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes("ignore-next-line") || (i > 0 && lines[i - 1].includes("ignore-next-line"))) continue;
    for (const rule of active_rules) {
      if (rule.pattern.test(line)) {
        findings.push({ rule: rule.id, severity: rule.severity, file: rel, line: i + 1, message: rule.message });
      }
    }
  }
  return findings;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    print_help();
    process.exit(0);
  }

  const json_mode = args.includes("--json");
  const config_idx = args.indexOf("--config");
  const config_path = config_idx !== -1 ? args[config_idx + 1] : undefined;
  const positional = args.filter((a, i) => !a.startsWith("--") && i !== config_idx + 1);
  const root_dir = path.resolve(positional[0] || process.cwd());

  const config = load_config(root_dir, config_path);
  const ignore_set = new Set(config.ignore_dirs);
  const active_rules = RULES.filter((r) => config.rules[r.id] !== false);

  const files = [];
  for (const src_dir of config.source_dirs) {
    walk_files(path.join(root_dir, src_dir), config.extensions, ignore_set, files);
  }

  const findings = files.flatMap((file) => scan_file(file, root_dir, active_rules));
  const errors = findings.filter((f) => f.severity === "error");

  if (json_mode) {
    console.log(JSON.stringify({ files_scanned: files.length, errors: errors.length, warnings: findings.length - errors.length, findings }, null, 2));
  } else {
    for (const f of findings) {
      console.log(`[${f.severity.toUpperCase()}] ${f.rule} ${f.file}:${f.line} — ${f.message}`);
    }
    console.log(`Scanned ${files.length} files: ${errors.length} error(s), ${findings.length - errors.length} warning(s).`);
  }

  process.exit(errors.length > 0 ? 1 : 0);
}

const is_main = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (is_main) main();
