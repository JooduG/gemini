"""Svelte 5 Epistemic Wrap-Up Workflow (run_workflow).

Mines recent trajectory() tool calls for Svelte hook/autofixer/lint failures
and drafts Triadic PITFALLS.md updates + graduation alerts.
"""
steps = await trajectory(tools=["run_command", "edit_file"], last=40)
svelte_failures = [
    {"index": s.index, "tool": s.tool, "output": s.output[:1500]}
    for s in steps
    if s.output and any(k in s.output for k in ("SVELTE_", "svelte-autofixer", "Svelte 5 post-edit audit"))
]

phase("Trajectory Mining")
log(f"Found {len(svelte_failures)} Svelte diagnostic event(s) in trajectory.")

if svelte_failures:
    phase("Epistemic Draft")
    draft = await agent(
        f"Draft concise Triadic PITFALLS.md updates (Trigger / Wrong Behavior / Correct Behavior) from these Svelte failures, and flag any reaching Occurrences >= 4:\n{svelte_failures}",
        schema={"type": "string"},
        type_name="svelte-reactivity-auditor",
        role="Epistemic Curator",
        model="flash",
    )
    print(draft)
