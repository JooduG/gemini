---
name: svelte-feedback
description: >-
  Post-correction epistemic curator for Svelte 5 and SvelteKit mistakes. Use when
  the user has just corrected a Svelte or SvelteKit mistake the agent made, to
  record Triadic scar tissue in local PITFALLS.md or file an upstream
  svelte-autofixer issue in sveltejs/ai-tools. Do NOT use for initial component
  builds (use `svelte-runes` or `svelte-ui-craft`), unrelated bugs, or personal
  style tweaks.
---

# Svelte Epistemic Curator & Upstream Feedback

Turn a user-corrected Svelte/SvelteKit mistake into durable prevention. Always fix the user's workspace code first before recording feedback.

## Track A: Local `PITFALLS.md` Capture

1. **Classify**: Determine whether the mistake belongs in `svelte-runes/PITFALLS.md` (runes, reactivity, `$effect`, SSR, MCP) or `svelte-ui-craft/PITFALLS.md` (Bits UI v1, overlays, View Transitions).
2. **Update or Append**:
   - If an existing `[PF-*]` entry matches, increment `(Occurrences: N)` by `1`.
   - If `Occurrences >= 4`, flag it for graduation into `scripts/lib/rules-engine.mjs`.
   - Otherwise append a new Triadic entry (`Trigger`, `Wrong Behavior` with `// Bad`, `Correct Behavior` with `// Good`, `(Occurrences: 1)`).

## Track B: Upstream `sveltejs/ai-tools` Autofixer Issue

Only proceed if the mistake is a generalizable Svelte/SvelteKit rule that `svelte-autofixer` missed, misdiagnosed, or could catch automatically (skip personal naming preferences or app-specific bugs).

- **Protocol & Issue Filing**: Read [references/upstream-issue-protocol.md](./references/upstream-issue-protocol.md) for minimal-reproduction rules, `svelte-autofixer` verification, `gh issue create --repo sveltejs/ai-tools`, and the browser URL fallback.
