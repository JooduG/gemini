import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks.js");

function run_breaker(payload) {
  const result = spawnSync("node", [HOOKS_PATH, "circuit-breaker"], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
}

test("circuit-breaker triggers on 3rd consecutive failure and resets on success", () => {
  const tmp_dir = fs.mkdtempSync(path.join(os.tmpdir(), "hooks-cb-"));
  try {
    const fail = { toolCall: { name: "run_command" }, error: "Command failed", workspacePaths: [tmp_dir] };
    assert.equal(run_breaker(fail).feedback, undefined);
    assert.equal(run_breaker(fail).feedback, undefined);
    const third = run_breaker(fail);
    assert.match(third.feedback, /CIRCUIT BREAKER TRIGGERED/i);

    const pass = { toolCall: { name: "run_command" }, toolResult: "ok (0 errors)", workspacePaths: [tmp_dir] };
    assert.equal(run_breaker(pass).feedback, undefined);
    assert.equal(fs.existsSync(path.join(tmp_dir, "scratch", ".tool-failures.json")), false);
  } finally {
    fs.rmSync(tmp_dir, { recursive: true, force: true });
  }
});

test("circuit-breaker respects custom threshold from .agents/hooks.config.json", () => {
  const tmp_dir = fs.mkdtempSync(path.join(os.tmpdir(), "hooks-cb-cfg-"));
  try {
    fs.mkdirSync(path.join(tmp_dir, ".agents"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp_dir, ".agents", "hooks.config.json"),
      JSON.stringify({ scratch_dir: "scratch", circuit_breaker_threshold: 2 }),
      "utf8"
    );
    const fail = { toolCall: { name: "run_command" }, error: "boom", workspacePaths: [tmp_dir] };
    assert.equal(run_breaker(fail).feedback, undefined);
    assert.match(run_breaker(fail).feedback, /2 Consecutive Tool Failures/i);
  } finally {
    fs.rmSync(tmp_dir, { recursive: true, force: true });
  }
});
