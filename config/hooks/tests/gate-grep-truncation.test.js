import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks.js");

function run_grep_truncation(payload) {
  const result = spawnSync("node", [HOOKS_PATH, "grep-truncation"], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
}

test("grep-truncation emits feedback when results are capped at 50", () => {
  const output = run_grep_truncation({
    toolCall: { name: "grep_search" },
    toolResult: "Total results are capped at 50 matches",
  });
  assert.equal(output.decision, "allow");
  assert.match(output.feedback, /Truncation Detected/i);
});

test("grep-truncation stays silent for complete results", () => {
  const output = run_grep_truncation({
    toolCall: { name: "grep_search" },
    toolResult: "Found 3 matches in src/",
  });
  assert.equal(output.decision, "allow");
  assert.equal(output.feedback, undefined);
});
