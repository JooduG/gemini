/**
 * config/hooks/gates.js
 * Global lifecycle hook registry — single source of truth for Antigravity hooks.
 *
 * GATE_TABLE drives both `node config/hooks/gates.js --dump` (regenerates
 * `config/hooks.json`) and `hooks.js` dispatch registration.
 *
 * Deferred as opt-in per project (not included globally):
 *   - sequential-thinking-gate (depends on project-specific high-risk spine)
 *   - file-architecture-gate (depends on project header/changelog conventions)
 *   - planning-handoff-gate (depends on project CHANGELOG/ROADMAP thresholds)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const GATE_TABLE = Object.freeze([
  {
    id: "destructive-command-guard",
    event: "PreToolUse",
    matcher: "run_command",
    subcommand: "command-guard",
    timeout: 10,
    description: "3-tier security gate: DENY destructive git/rm, ASK on sensitive ops, ALLOW the rest.",
  },
  {
    id: "mcp-argument-normalizer",
    event: "PreToolUse",
    matcher: "call_mcp_tool",
    subcommand: "mcp-argument-normalizer",
    timeout: 10,
    description: "Normalizes sequentialthinking camelCase args and enriches available_tools.",
  },
  {
    id: "grep-truncation-breaker",
    event: "PostToolUse",
    matcher: "grep_search",
    subcommand: "grep-truncation",
    timeout: 10,
    description: "Hard stop when ripgrep results cap at 50 matches: mandates subdirectory-filtered re-search.",
  },
  {
    id: "strike-circuit-breaker",
    event: "PostToolUse",
    matcher: ".*",
    subcommand: "circuit-breaker",
    timeout: 10,
    description: "3-strike self-audit: 3 consecutive tool failures mandate sequentialthinking self-audit.",
  },
  {
    id: "workspace-hygiene-gate",
    event: "Stop",
    matcher: "",
    subcommand: "stop-hygiene",
    timeout: 15,
    description: "Blocks stop when transient debris (.tmp/.log/scratch_*/temp_*) litters the repo root.",
  },
]);

/**
 * Renders GATE_TABLE as a global hooks.json document.
 *
 * @param {string} [hooks_script_path] Absolute or relative path to hooks.js.
 * @returns {Record<string, any>}
 */
export function render_hooks_json(hooks_script_path) {
  const script_path = (hooks_script_path || path.join(path.dirname(fileURLToPath(import.meta.url)), "hooks.js")).replace(/\\/g, "/");
  const document = {};
  for (const gate of GATE_TABLE) {
    const command = `node "${script_path}" ${gate.subcommand}`;
    document[gate.id] = {
      [gate.event]:
        gate.matcher ?
          [
            {
              matcher: gate.matcher,
              hooks: [{ type: "command", command, timeout: gate.timeout }],
            },
          ]
        : [{ type: "command", command, timeout: gate.timeout }],
    };
  }
  return document;
}

const is_main_execution = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (is_main_execution) {
  const flag = process.argv[2];
  if (flag === "--dump") {
    const out_path = process.argv[3] || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks.json");
    fs.writeFileSync(out_path, JSON.stringify(render_hooks_json(), null, 2) + "\n", "utf8");
    console.log(`GATE_TABLE dumped to ${out_path} (${GATE_TABLE.length} gates).`);
  } else if (flag === "--list") {
    for (const gate of GATE_TABLE) {
      console.log(`${gate.id} [${gate.event}${gate.matcher ? ` ${gate.matcher}` : ""}] -> hooks.js ${gate.subcommand}`);
    }
  } else {
    console.error("Usage: node gates.js [--dump [out-path] | --list]");
    process.exit(1);
  }
}
