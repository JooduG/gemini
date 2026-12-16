"""Svelte 5 Sweep Audit Workflow (run_workflow).

1. Static Scan via svelte-check.mjs lint
2. Parallel flash fan-out (svelte-reactivity-auditor + svelte-a11y-auditor)
3. Pro synthesis into deduplicated P0/P1/P2 action plan
"""
import json
import subprocess

SVELTE_CHECK = r"C:\Users\johng\.gemini\config\plugins\svelte\scripts\svelte-check.mjs"
target = args.get("target", "src") if "args" in dir() else "src"

phase("Static Scan")
proc = subprocess.run(["node", SVELTE_CHECK, "lint", target], capture_output=True, text=True)
try:
    static_report = json.loads(proc.stdout or "{}")
except json.JSONDecodeError:
    static_report = {"scanned": 0, "errors": 0, "warnings": 0, "files": []}

flagged = [entry["file"] for entry in static_report.get("files", [])][:10]
log(f"Static scan: {static_report.get('scanned', 0)} files, {len(flagged)} flagged.")

if not flagged:
    log("No static violations found; skipping deep fan-out.")
else:
    phase("Parallel Specialist Audit")
    reactivity_reports, a11y_reports = await parallel(
        [0, 1],
        lambda idx: (
            parallel(
                flagged,
                lambda f: agent(
                    f"Audit {f} for Svelte 5 reactivity pitfalls and runes compliance. Cite path:line.",
                    schema={"type": "string"},
                    type_name="svelte-reactivity-auditor",
                    role=f"Reactivity: {f.split('/')[-1]}",
                    model="flash",
                ),
            )
            if idx == 0
            else parallel(
                flagged,
                lambda f: agent(
                    f"Audit {f} for Svelte 5 accessibility, Bits UI v1, and View Transition issues. Cite path:line.",
                    schema={"type": "string"},
                    type_name="svelte-a11y-auditor",
                    role=f"A11y: {f.split('/')[-1]}",
                    model="flash",
                ),
            )
        ),
    )

    phase("Synthesis")
    summary = await agent(
        f"Synthesize a deduplicated P0/P1/P2 action plan from:\nReactivity: {reactivity_reports}\nA11y: {a11y_reports}",
        schema={"type": "string"},
        role="Synthesize Audit Plan",
        model="pro",
    )
    print(summary)
