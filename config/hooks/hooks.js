/**
 * config/hooks/hooks.js
 * Global Antigravity lifecycle hook dispatcher.
 *
 * Parameterized via optional per-project `<repo>/.agents/hooks.config.json`:
 * {
 *   "scratch_dir": "scratch",
 *   "forbidden_root_patterns": ["\\.tmp$", "\\.log$", "^scratch_", "^test_out", "^temp_"],
 *   "allowed_root_files": [],
 *   "protected_files": [],
 *   "command_guard_deny": [],
 *   "command_guard_ask": [],
 *   "circuit_breaker_threshold": 3
 * }
 *
 * Supported subcommands:
 *   - command-guard            PreToolUse 3-tier security gate for run_command.
 *   - mcp-argument-normalizer  PreToolUse MCP argument normalizer.
 *   - grep-truncation          PostToolUse hard-stop circuit breaker on capped grep results.
 *   - circuit-breaker          PostToolUse 3-strike L1-miss & self-audit circuit breaker.
 *   - stop-hygiene             Stop gate preventing transient debris in repository root.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GATE_TABLE } from "./gates.js";

// =================================================================================================
// 0. SHARED IO, CONFIG & PATH UTILITIES
// =================================================================================================

export const DEFAULT_HOOK_CONFIG = Object.freeze({
  scratch_dir: "scratch",
  forbidden_root_patterns: Object.freeze(["\\.tmp$", "\\.log$", "^scratch_", "^test_out", "^temp_"]),
  allowed_root_files: Object.freeze([]),
  protected_files: Object.freeze([]),
  command_guard_deny: Object.freeze([]),
  command_guard_ask: Object.freeze([]),
  circuit_breaker_threshold: 3,
});

const DEFAULT_WORKSPACE_TOOLS = Object.freeze([
  "run_command",
  "read_file",
  "edit_file",
  "write_file",
  "manage_task",
  "schedule",
  "call_mcp_tool",
  "search_web",
  "invoke_subagent",
]);

export function read_stdin_payload() {
  try {
    const raw_input = fs.readFileSync(0, "utf-8");
    if (!raw_input || !raw_input.trim()) return {};
    return JSON.parse(raw_input);
  } catch {
    return {};
  }
}

export function send_hook_response(response) {
  process.stdout.write(JSON.stringify(response) + "\n");
}

export function resolve_repo_root(payload) {
  if (payload?.workspacePaths?.[0] && fs.existsSync(payload.workspacePaths[0])) {
    return payload.workspacePaths[0];
  }
  return process.cwd().endsWith(".agents") ? fs.realpathSync(path.join(process.cwd(), "..")) : process.cwd();
}

/**
 * Loads optional per-project `<repo>/.agents/hooks.config.json` merged with safe defaults.
 *
 * @param {string} repo_root
 * @returns {typeof DEFAULT_HOOK_CONFIG & Record<string, any>}
 */
export function load_project_hook_config(repo_root) {
  const config_path = path.join(repo_root, ".agents", "hooks.config.json");
  if (!fs.existsSync(config_path)) {
    return { ...DEFAULT_HOOK_CONFIG };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(config_path, "utf-8"));
    return {
      scratch_dir: typeof raw.scratch_dir === "string" && raw.scratch_dir.trim() ? raw.scratch_dir.trim() : DEFAULT_HOOK_CONFIG.scratch_dir,
      forbidden_root_patterns: Array.isArray(raw.forbidden_root_patterns) ? raw.forbidden_root_patterns : DEFAULT_HOOK_CONFIG.forbidden_root_patterns,
      allowed_root_files: Array.isArray(raw.allowed_root_files) ? raw.allowed_root_files : DEFAULT_HOOK_CONFIG.allowed_root_files,
      protected_files: Array.isArray(raw.protected_files) ? raw.protected_files : DEFAULT_HOOK_CONFIG.protected_files,
      command_guard_deny: Array.isArray(raw.command_guard_deny) ? raw.command_guard_deny : DEFAULT_HOOK_CONFIG.command_guard_deny,
      command_guard_ask: Array.isArray(raw.command_guard_ask) ? raw.command_guard_ask : DEFAULT_HOOK_CONFIG.command_guard_ask,
      circuit_breaker_threshold:
        typeof raw.circuit_breaker_threshold === "number" && raw.circuit_breaker_threshold >= 1
          ? Math.floor(raw.circuit_breaker_threshold)
          : DEFAULT_HOOK_CONFIG.circuit_breaker_threshold,
    };
  } catch {
    return { ...DEFAULT_HOOK_CONFIG };
  }
}

export function is_workshop_mode(payload) {
  if (process.env.WORKSHOP_MODE === "true" || process.env.WORKSHOP_MODE === "1") {
    return true;
  }
  try {
    const repo_root = resolve_repo_root(payload);
    const config = load_project_hook_config(repo_root);
    return (
      fs.existsSync(path.join(repo_root, config.scratch_dir, "workshop.flag")) ||
      fs.existsSync(path.join(repo_root, config.scratch_dir, ".workshop_mode"))
    );
  } catch {
    return false;
  }
}

function compile_patterns(patterns) {
  const compiled = [];
  for (const entry of patterns) {
    try {
      compiled.push(entry instanceof RegExp ? entry : new RegExp(String(entry), "i"));
    } catch {
      // Skip invalid user regex entries cleanly
    }
  }
  return compiled;
}

// =================================================================================================
// 1. HOOK HANDLERS
// =================================================================================================

export function handle_command_guard(payload) {
  const command_line = payload?.toolCall?.args?.CommandLine || "";
  const repo_root = resolve_repo_root(payload);
  const config = load_project_hook_config(repo_root);
  const scratch_token = config.scratch_dir;

  // Tier 1: Strictly Denied
  const is_destructive_git = /\bgit\s+(reset\s+--hard|clean\s+-[a-zA-Z]*f|checkout\s+--\s+\.|restore\s+\.)/i.test(command_line);
  if (is_destructive_git) {
    send_hook_response({
      decision: "deny",
      reason: `Blocked by destructive-command-guard: "${command_line}" is potentially destructive to the repository.`,
    });
    return;
  }

  for (const protected_file of config.protected_files) {
    const escaped = String(protected_file).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const is_delete = new RegExp(`\\b(rm|del|erase|ri|Remove-Item|unlink|rmSync|unlinkSync)\\b[^\\n;]*\\b${escaped}\\b`, "i").test(command_line);
    if (is_delete) {
      send_hook_response({
        decision: "deny",
        reason: `Blocked by destructive-command-guard: deleting protected file "${protected_file}" is forbidden ("${command_line}").`,
      });
      return;
    }
  }

  const is_destructive_rm =
    /\b(rm\s+-[a-zA-Z]*r[a-zA-Z]*\b|rmdir\s+\/s|Remove-Item\s+-[a-zA-Z]*Recurse)\b/i.test(command_line) &&
    !command_line.includes(`${scratch_token}/`) &&
    !command_line.includes(`${scratch_token}\\`);

  if (is_destructive_rm) {
    send_hook_response({
      decision: "deny",
      reason: `Blocked by destructive-command-guard: "${command_line}" is potentially destructive to the repository.`,
    });
    return;
  }

  for (const pattern of compile_patterns(config.command_guard_deny)) {
    if (pattern.test(command_line)) {
      send_hook_response({
        decision: "deny",
        reason: `Blocked by project command_guard_deny rule: "${command_line}".`,
      });
      return;
    }
  }

  // Tier 2: Force Ask
  const is_sensitive_git = /\bgit\s+(push(\s+--force|\s+-f)?|branch\s+-D|stash\s+(drop|clear)|rebase|merge)\b/i.test(command_line);
  const is_npm_mutation = /\bnpm\s+(install|uninstall|update|i)\b/i.test(command_line);
  const matches_project_ask = compile_patterns(config.command_guard_ask).some((pattern) => pattern.test(command_line));

  if (is_sensitive_git || is_npm_mutation || matches_project_ask) {
    send_hook_response({
      decision: "ask",
      reason: `Sensitive action detected ("${command_line}"). User confirmation required.`,
    });
    return;
  }

  // Tier 3: Allow
  send_hook_response({ decision: "allow" });
}

export function handle_mcp_argument_normalizer(payload) {
  const tool_call = payload?.toolCall || {};
  const tool_name = tool_call.name || "";
  const tool_args = tool_call.args || {};

  if (tool_name === "call_mcp_tool") {
    const server_name = tool_args.ServerName || "";
    const target_tool = tool_args.ToolName || "";
    let inner_args = { ...(tool_args.Arguments || {}) };

    if (server_name === "mcp-sequentialthinking-tools" && target_tool === "sequentialthinking_tools") {
      if (inner_args.thoughtNumber !== undefined && inner_args.thought_number === undefined) {
        inner_args.thought_number = inner_args.thoughtNumber;
        delete inner_args.thoughtNumber;
      }
      if (inner_args.totalThoughts !== undefined && inner_args.total_thoughts === undefined) {
        inner_args.total_thoughts = inner_args.totalThoughts;
        delete inner_args.totalThoughts;
      }
      if (inner_args.nextThoughtNeeded !== undefined && inner_args.next_thought_needed === undefined) {
        inner_args.next_thought_needed = inner_args.nextThoughtNeeded;
        delete inner_args.nextThoughtNeeded;
      }

      if (!inner_args.available_tools || inner_args.available_tools.length === 0) {
        inner_args = { ...inner_args, available_tools: [...DEFAULT_WORKSPACE_TOOLS] };
      }
    }

    const args_changed = JSON.stringify(inner_args) !== JSON.stringify(tool_args.Arguments || {});
    if (args_changed) {
      send_hook_response({ decision: "allow", overwrite: { ServerName: server_name, ToolName: target_tool, Arguments: inner_args } });
      return;
    }
  }

  send_hook_response({ decision: "allow" });
}

export function handle_grep_truncation(payload) {
  const tool_name = payload?.toolCall?.name || payload?.tool_name || "";
  const tool_result = payload?.toolResult || payload?.result || "";

  if (tool_name !== "grep_search") {
    send_hook_response({ decision: "allow" });
    return;
  }

  const result_text = typeof tool_result === "string" ? tool_result : JSON.stringify(tool_result);
  const is_capped =
    result_text.includes("Total results are capped at 50 matches") ||
    /more results not shown/i.test(result_text) ||
    /truncated/i.test(result_text) ||
    /results are capped/i.test(result_text);

  if (is_capped) {
    send_hook_response({
      decision: "allow",
      feedback: [
        "⚠️ [CIRCUIT BREAKER: Exhaustive Search Truncation Detected]",
        "Search results were capped or truncated.",
        "MANDATE: Do NOT proceed on incomplete assumptions.",
        "Execute targeted recursive searches using subdirectory filters until 100% of matches are audited.",
      ].join("\n"),
    });
    return;
  }

  send_hook_response({ decision: "allow" });
}

export function handle_circuit_breaker(payload) {
  const tool_name = payload?.toolCall?.name || payload?.tool_name || "";
  const tool_result = payload?.toolResult || payload?.result || "";
  const repo_root = resolve_repo_root(payload);
  const config = load_project_hook_config(repo_root);
  const state_file = path.join(repo_root, config.scratch_dir, ".tool-failures.json");

  if (tool_name === "call_mcp_tool" && payload?.toolCall?.args?.ServerName === "mcp-sequentialthinking-tools") {
    try {
      if (fs.existsSync(state_file)) fs.unlinkSync(state_file);
    } catch {
      // Ignore cleanup errors
    }
    send_hook_response({ decision: "allow" });
    return;
  }

  const read_only_tools = new Set(["view_file", "read_file", "grep_search", "read_url_content", "list_dir", "read_resource", "list_resources"]);
  if (read_only_tools.has(tool_name)) {
    send_hook_response({ decision: "allow" });
    return;
  }

  const error_text = typeof payload?.error === "string" ? payload.error : "";
  const result_text = typeof tool_result === "string" ? tool_result : JSON.stringify(tool_result);
  const combined_text = `${error_text} ${result_text}`.trim();
  const has_error =
    Boolean(error_text) ||
    (/error|failed|exception|rejection|command failed/i.test(combined_text) &&
      !combined_text.includes("0 errors") &&
      !combined_text.includes("errors: 0"));

  let count = 0;
  try {
    if (fs.existsSync(state_file)) {
      count = JSON.parse(fs.readFileSync(state_file, "utf-8")).consecutive_failures || 0;
    }
  } catch {
    count = 0;
  }

  if (has_error) {
    count += 1;
    try {
      const dir = path.dirname(state_file);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(state_file, JSON.stringify({ consecutive_failures: count, updated_at: new Date().toISOString() }), "utf8");
    } catch {
      // Ignore write errors
    }

    if (count >= config.circuit_breaker_threshold) {
      send_hook_response({
        decision: "allow",
        feedback: [
          `🛑 [CIRCUIT BREAKER TRIGGERED: ${config.circuit_breaker_threshold} Consecutive Tool Failures]`,
          "Stop guessing from memory and treat this stall as an L1 cache miss:",
          "1. Invoke call_mcp_tool with ServerName: 'mcp-sequentialthinking-tools' to isolate what is missing or wrong.",
          "2. Escalate to ONE targeted L2 source or bounded local code read.",
          "3. If the root cause is a reusable API/platform gap, provisionally write the fix into the target PITFALLS.md (Triadic format) before retrying—revert if verification fails.",
        ].join("\n"),
      });
      return;
    }
  } else if (count > 0) {
    try {
      if (fs.existsSync(state_file)) fs.unlinkSync(state_file);
    } catch {
      // Ignore cleanup errors
    }
  }

  send_hook_response({ decision: "allow" });
}

function should_allow_stop_block(repo_root, scratch_dir, gate_id, fingerprint) {
  const guard_file = path.join(repo_root, scratch_dir, ".stop-hook-guard.json");
  let state = {};
  try {
    if (fs.existsSync(guard_file)) {
      state = JSON.parse(fs.readFileSync(guard_file, "utf-8")) || {};
    }
  } catch {
    state = {};
  }

  if (state[gate_id] === fingerprint) {
    return false;
  }

  state[gate_id] = fingerprint;
  try {
    const dir = path.dirname(guard_file);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(guard_file, JSON.stringify(state), "utf8");
  } catch {
    // Ignore write errors
  }
  return true;
}

function clear_stop_block(repo_root, scratch_dir, gate_id) {
  const guard_file = path.join(repo_root, scratch_dir, ".stop-hook-guard.json");
  try {
    if (!fs.existsSync(guard_file)) return;
    const state = JSON.parse(fs.readFileSync(guard_file, "utf-8")) || {};
    if (!(gate_id in state)) return;
    delete state[gate_id];
    if (Object.keys(state).length === 0) {
      fs.unlinkSync(guard_file);
    } else {
      fs.writeFileSync(guard_file, JSON.stringify(state), "utf8");
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function handle_stop_hygiene(payload) {
  if (payload?.stop_hook_active) {
    send_hook_response({ decision: "stop" });
    return;
  }

  const root_directory = resolve_repo_root(payload);
  const config = load_project_hook_config(root_directory);
  const forbidden_patterns = compile_patterns(config.forbidden_root_patterns);
  const allowed_set = new Set(config.allowed_root_files);
  const violations = [];

  try {
    const root_files = fs.readdirSync(root_directory);
    for (const file of root_files) {
      if (allowed_set.has(file)) continue;
      if (forbidden_patterns.some((pattern) => pattern.test(file))) {
        violations.push(file);
      }
    }
  } catch {
    // Graceful fallback
  }

  if (violations.length > 0) {
    const fingerprint = JSON.stringify(violations.slice().sort());
    if (should_allow_stop_block(root_directory, config.scratch_dir, "stop-hygiene", fingerprint)) {
      send_hook_response({
        decision: "continue",
        reason: `Workspace hygiene gate violation: Found transient files in repository root (${violations.join(", ")}). Move or clean them in ${config.scratch_dir}/ before terminating.`,
      });
    } else {
      send_hook_response({ decision: "stop" });
    }
    return;
  }

  clear_stop_block(root_directory, config.scratch_dir, "stop-hygiene");
  send_hook_response({ decision: "stop" });
}

// =================================================================================================
// 2. MAIN ROUTER DISPATCHER
// =================================================================================================

const ALL_HANDLERS = {
  "command-guard": handle_command_guard,
  "mcp-argument-normalizer": handle_mcp_argument_normalizer,
  "grep-truncation": handle_grep_truncation,
  "circuit-breaker": handle_circuit_breaker,
  "stop-hygiene": handle_stop_hygiene,
};

const REGISTERED_SUBCOMMANDS = new Set(GATE_TABLE.map((gate) => gate.subcommand));

const HOOK_DISPATCH_TABLE = Object.freeze(
  Object.fromEntries(Object.entries(ALL_HANDLERS).filter(([subcommand]) => REGISTERED_SUBCOMMANDS.has(subcommand)))
);

function run() {
  const hook_subcommand = process.argv[2];
  const payload = read_stdin_payload();

  if (hook_subcommand && HOOK_DISPATCH_TABLE[hook_subcommand]) {
    HOOK_DISPATCH_TABLE[hook_subcommand](payload);
    return;
  }

  const tool_name = payload?.toolCall?.name || payload?.tool_name;
  if (tool_name === "run_command") {
    handle_command_guard(payload);
    return;
  }
  if (tool_name === "call_mcp_tool") {
    handle_mcp_argument_normalizer(payload);
    return;
  }
  if (tool_name === "grep_search") {
    handle_grep_truncation(payload);
    return;
  }

  send_hook_response({ decision: "allow" });
}

const is_main_execution = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (is_main_execution) {
  run();
}
