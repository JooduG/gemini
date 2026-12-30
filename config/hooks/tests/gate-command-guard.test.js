import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks.js");

function run_guard(command_line, workspace_dir) {
  const payload = {
    toolCall: { name: "run_command", args: { CommandLine: command_line } },
    ...(workspace_dir ? { workspacePaths: [workspace_dir] } : {}),
  };
  const result = spawnSync("node", [HOOKS_PATH, "command-guard"], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
}

test("command-guard denies destructive git commands", () => {
  assert.equal(run_guard("git reset --hard HEAD").decision, "deny");
  assert.equal(run_guard("git clean -fd").decision, "deny");
});

test("command-guard denies recursive delete outside scratch and allows inside scratch", () => {
  assert.equal(run_guard("rm -rf src").decision, "deny");
  assert.equal(run_guard("rm -rf scratch/temp").decision, "allow");
});

test("command-guard asks on sensitive git and npm mutations", () => {
  assert.equal(run_guard("git push --force").decision, "ask");
  assert.equal(run_guard("npm install lodash").decision, "ask");
});

test("command-guard allows safe commands", () => {
  assert.equal(run_guard("git status").decision, "allow");
});

test("command-guard respects project .agents/hooks.config.json protected_files and custom rules", () => {
  const tmp_dir = fs.mkdtempSync(path.join(os.tmpdir(), "hooks-cmd-"));
  try {
    fs.mkdirSync(path.join(tmp_dir, ".agents"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp_dir, ".agents", "hooks.config.json"),
      JSON.stringify({
        scratch_dir: "tmp_work",
        protected_files: ["index.html"],
        command_guard_deny: ["\\bdropdb\\b"],
        command_guard_ask: ["\\bdeploy\\b"],
      }),
      "utf8"
    );
    assert.equal(run_guard("rm index.html", tmp_dir).decision, "deny");
    assert.equal(run_guard("rm -rf tmp_work/cache", tmp_dir).decision, "allow");
    assert.equal(run_guard("dropdb prod", tmp_dir).decision, "deny");
    assert.equal(run_guard("npm run deploy", tmp_dir).decision, "ask");
  } finally {
    fs.rmSync(tmp_dir, { recursive: true, force: true });
  }
});
