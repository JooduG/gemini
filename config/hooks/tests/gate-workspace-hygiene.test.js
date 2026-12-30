import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks.js");

function run_hygiene(workspace_dir) {
  const result = spawnSync("node", [HOOKS_PATH, "stop-hygiene"], {
    input: JSON.stringify({ workspacePaths: [workspace_dir] }),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
}

test("stop-hygiene blocks once on root debris and allows clean root", () => {
  const tmp_dir = fs.mkdtempSync(path.join(os.tmpdir(), "hooks-hyg-"));
  try {
    assert.equal(run_hygiene(tmp_dir).decision, "stop");
    fs.writeFileSync(path.join(tmp_dir, "debug.log"), "noise", "utf8");
    const first = run_hygiene(tmp_dir);
    assert.equal(first.decision, "continue");
    assert.match(first.reason, /debug\.log/);
    // Second run with identical debris must not loop forever
    assert.equal(run_hygiene(tmp_dir).decision, "stop");
  } finally {
    fs.rmSync(tmp_dir, { recursive: true, force: true });
  }
});

test("stop-hygiene respects allowed_root_files in .agents/hooks.config.json", () => {
  const tmp_dir = fs.mkdtempSync(path.join(os.tmpdir(), "hooks-hyg-cfg-"));
  try {
    fs.mkdirSync(path.join(tmp_dir, ".agents"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp_dir, ".agents", "hooks.config.json"),
      JSON.stringify({ allowed_root_files: ["server.log"] }),
      "utf8"
    );
    fs.writeFileSync(path.join(tmp_dir, "server.log"), "ok", "utf8");
    assert.equal(run_hygiene(tmp_dir).decision, "stop");
  } finally {
    fs.rmSync(tmp_dir, { recursive: true, force: true });
  }
});
