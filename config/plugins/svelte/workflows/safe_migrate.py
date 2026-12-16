"""Svelte 5 Safe Migrate Workflow (run_workflow).

1. Read-only svelte-patch-architect returns {files: [{path, content}], notes}
2. Deterministic gate runs svelte-check.mjs lint on temp buffers (retries once on failure)
3. Writes to disk ONLY when deterministic gate exits 0
"""
import json
import os
import subprocess
import tempfile

SVELTE_CHECK = r"C:\Users\johng\.gemini\config\plugins\svelte\scripts\svelte-check.mjs"
PATCH_SCHEMA = {
    "type": "object",
    "properties": {
        "files": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"path": {"type": "string"}, "content": {"type": "string"}},
                "required": ["path", "content"],
            },
        },
        "notes": {"type": "string"},
    },
    "required": ["files", "notes"],
}

target_files = args.get("files", []) if "args" in dir() else []
goal = args.get("goal", "Migrate to clean Svelte 5 runes") if "args" in dir() else "Migrate to clean Svelte 5 runes"

phase("Patch Synthesis")
architect = agent(
    "Synthesize clean Svelte 5 migrations and return complete file contents via finish.",
    type_name="svelte-patch-architect",
    role="Patch Architect",
)
proposal = await architect(f"Goal: {goal}\nTarget files: {target_files}", schema=PATCH_SCHEMA)

phase("Deterministic Gate")
for attempt in range(2):
    with tempfile.TemporaryDirectory() as tmpdir:
        for item in proposal["files"]:
            rel = os.path.basename(item["path"])
            with open(os.path.join(tmpdir, rel), "w", encoding="utf-8") as fh:
                fh.write(item["content"])
        proc = subprocess.run(["node", SVELTE_CHECK, "lint", "--strict", tmpdir], capture_output=True, text=True)
        if proc.returncode == 0:
            for item in proposal["files"]:
                with open(item["path"], "w", encoding="utf-8") as fh:
                    fh.write(item["content"])
            log(f"Committed {len(proposal['files'])} file(s) after passing deterministic gate.")
            print(json.dumps({"committed": [f["path"] for f in proposal["files"]], "notes": proposal["notes"]}))
            break
        if attempt == 0:
            proposal = await architect(f"Deterministic lint failed:\n{proc.stdout}\nFix all errors and return complete files.", schema=PATCH_SCHEMA)
        else:
            raise RuntimeError(f"Safe migrate aborted after 2 failed lint gates:\n{proc.stdout}")
