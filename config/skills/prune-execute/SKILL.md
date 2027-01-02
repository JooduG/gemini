---
name: prune-execute
description: "Executes an approved in-place simplification and pruning checklist after a prune-expose audit—deleting dead state, inlining <3-caller wrappers, and merging redundant sibling fragments. Use when applying user-approved cleanup, flattening, or pruning items. Do NOT use for unapproved read-only audits (prune-expose), ground-up module re-imagining or primitive redesigns (refactor), or prose cleanup (deslop-prose)."
---

# Prune Execute (Approved Pruning Cutover)

Execute strictly the user-approved `prune-expose` items in verifiable vertical slices (`<= 5` files per slice for structural changes; mechanical caller updates for a single approved rename or inline may land in one atomic pass so the build never breaks mid-slice) while preserving the Load-Bearing Core Contract.

## Execution Rules

- **Pre-Flight Check:** Read the project's `AGENTS.md` to confirm layer boundaries, naming conventions, and required verification commands.
- **Layer & Barrel Purity:** Obey the project's layer rules and barrel conventions: use module alias barrels cross-folder (if configured), relative imports in-folder, and update barrel `index` re-exports + unit-test mocks cleanly. After removing or privatizing any `export`, check the folder's barrel file for stale named re-exports and run the project's build alongside tests so bundler missing-export errors are caught immediately.
- **Rule of Three Inlining:** Inline `< 3`-caller wrappers unless they enforce a layer/trust boundary or atomically mutate `2+` coupled fields (never emit comma-operator expressions or replace reactive store setters with `Object.assign`).
- **Fail Fast Internally:** Strip redundant internal checks only after confirming entry-boundary validation; retain explicit rejection/abort handling on async queues, database writes, and background jobs.
- **Drop Incidental Behavior:** Do not preserve incidental behavior outside the approved Load-Bearing Core Contract.
- **Semantic Consolidation:** Rename merged symbols using full domain words (matching project casing conventions, zero lazy abbreviations) and clean up duplicate spreads, ternaries, or dead imports left behind.
- **Lifecycle & Test Hygiene:** Keep teardown/cleanup listeners, timers, and resource disposal intact. Reset **every** stateful field in `reset_*` test helpers and update partial test mocks when removing optional chaining. Never wrap method-bearing service facades in `Object.freeze()` when collapsing classes into plain objects (breaks `vi.spyOn` / mock spying with `Cannot redefine property` in unit tests); reserve `Object.freeze()` for pure constant data tables.

## Mandatory Pre-Completion Gate

Execute all four checks (using `; if ($?) { ... }` chaining in PowerShell 5.1):

1. **Self-review `git diff`:** Inspect every hunk for duplicate spreads, redundant branches, or awkward inlined expressions.
2. **Exhaustive symbol sweep:** Search source, scripts, and docs for every deleted/renamed symbol (narrowing subdirectories if results are truncated) and run the project's dead-code check if available.
3. **Contract & doc sync:** Update project specs (`README.md`, `CHANGELOG.md`, etc.) when public exports, contracts, or file topology change.
4. **Full verification & build gate:** Run the project's lint, test, and build commands and report exact outputs.

End your response with `[skill: prune-execute]`.
