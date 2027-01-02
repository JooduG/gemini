---
name: prune-expose
description: "Read-only complexity audit that exposes over-engineering, dead state, speculative abstractions, unnecessary indirection, and internal defensive boilerplate before pruning. Use when asked to expose bloat, flatten, simplify, or audit a file, module, or directory for pruning candidates. Do NOT use for editing code (prune-execute), ground-up architectural re-imagining (refactor), or prose cleanup (deslop-prose)."
---

# Prune Expose (Read-Only Complexity Audit)

**Hard lock: Do NOT edit, create, or delete any files.** Output only a structured complexity audit and consolidation proposal for user approval.

## Discovery & What to Hunt For

Separate production call counts from test call counts using the project's dead-code/unused-export checker, dependency graph, and barrel/template references (never rely on AST call-graph counts alone):

1. **Pass-through wrappers (`< 3` production call sites):** Thin helpers or indirection that can be inlined cleanly without duplicating multi-line logic.
2. **Fragmented same-concern modules:** Co-changing sibling files within the **same architectural layer** that add hop count without isolating a contract.
3. **Speculative generality & dead state:** Zero-read flags, config exports without active consumers, ignored options-bag keys at downstream call sites, single-implementation abstractions, duplicate caches/lists, and legacy shims.
4. **Internal defensive boilerplate:** Empty `try/catch`, silent `catch { return; }`, redundant internal null checks already guaranteed by entry boundaries, and unreachable fallbacks.
5. **Parallel lookup tables & duplicated domain text:** Separate per-field maps (e.g., quotas split from the main taxonomy), hardcoded lists that can be derived via `.filter()`, split UI vs. error vs. prompt strings that repeat the same scope/syntax, or UI-jargon keys and legacy alias matchers.

## Guardrails (Do NOT Flag as Incidental)

- **Project Layer Boundaries & Sovereign Splits:** Read the project's `AGENTS.md` and architecture config (e.g., `.aislop/rules.yml` or equivalent) before auditing. Never propose merging across layer boundaries, barrel facades, or sovereign splits defined by the project.
- **Legitimate Host & Capability Guards:** Keep environment/platform detection, browser/runtime capability checks (e.g., Web Audio, Speech, Canvas), and test-runner environment guards.
- **Reverse Rule of Three & Atomic Mutations:** Keep helpers with `3+` production callers or helpers that atomically update `2+` coupled state fields (e.g., store setters, database transaction blocks).
- **Lifecycle & Test Hooks:** Check whether a `0`-caller symbol is a bootstrap/hydration guard, teardown/cleanup hook, script/CLI consumer, or `reset_*` test-isolation hook.

## Output Format

1. Group findings under the categories above with clickable file links, line ranges, and **production vs. test call counts**.
2. Classify each item as **`LOAD-BEARING`** (contract, host boundary, or layer facade) or **`INCIDENTAL`** (safe to delete, inline, or merge).
3. Summarize the **Load-Bearing Core Contract** that must survive.
4. Propose concrete vertical slices (`<= 5` files per slice) and stop for user approval before invoking `prune-execute`.
5. When combined with `/grill-me`, always emit the full read-only audit and slice table first before asking clarifying questions so the user can see every candidate.

End your response with `[skill: prune-expose]`.
