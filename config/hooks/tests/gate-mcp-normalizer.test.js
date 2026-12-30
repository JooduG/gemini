import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOKS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "hooks.js");

function run_normalizer(payload) {
  const result = spawnSync("node", [HOOKS_PATH, "mcp-argument-normalizer"], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim());
}

test("mcp-argument-normalizer converts camelCase args and adds available_tools", () => {
  const output = run_normalizer({
    toolCall: {
      name: "call_mcp_tool",
      args: {
        ServerName: "mcp-sequentialthinking-tools",
        ToolName: "sequentialthinking_tools",
        Arguments: {
          thoughtNumber: 1,
          totalThoughts: 3,
          nextThoughtNeeded: true,
        },
      },
    },
  });
  assert.equal(output.decision, "allow");
  assert.equal(output.overwrite.Arguments.thought_number, 1);
  assert.equal(output.overwrite.Arguments.total_thoughts, 3);
  assert.equal(output.overwrite.Arguments.next_thought_needed, true);
  assert.equal(output.overwrite.Arguments.thoughtNumber, undefined);
  assert.ok(Array.isArray(output.overwrite.Arguments.available_tools));
  assert.ok(output.overwrite.Arguments.available_tools.length > 0);
});

test("mcp-argument-normalizer passes unrelated MCP calls untouched", () => {
  const output = run_normalizer({
    toolCall: {
      name: "call_mcp_tool",
      args: {
        ServerName: "other-server",
        ToolName: "other_tool",
        Arguments: { foo: "bar" },
      },
    },
  });
  assert.equal(output.decision, "allow");
  assert.equal(output.overwrite, undefined);
});
