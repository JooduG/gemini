# Svelte 5 Known Pitfalls & Failure Parables

> **Tier 2 Empirical Scar Tissue**: Read this ledger before authoring, refactoring, or auditing `.svelte`, `.svelte.js`, or `.svelte.ts` files.

---

## Pitfalls

### `[PF-SV-001]` Non-Reactive Prop Snapshot (Occurrences: 1)

- **Trigger**: Computing a local variable directly from a `$props()` field at script top-level (e.g., `let color = type === "danger" ? "red" : "green"`).
- **Wrong Behavior**: Component script runs once on mount; `color` never updates when the parent passes a new `type` prop.
- **Correct Behavior**: Wrap prop-dependent computations in `$derived(...)` (`let color = $derived(type === "danger" ? "red" : "green")`).

---

### `[PF-SV-002]` Native `Map` / `Set` Inside `$state()` (Occurrences: 1)

- **Trigger**: Storing a native `new Map()` or `new Set()` in a `$state()` field and calling `.set()`, `.delete()`, or `.add()`.
- **Wrong Behavior**: Svelte 5 `$state` proxies plain objects and arrays, not built-in `Map`/`Set` instances. Mutations silently fail to trigger `$derived` or `$effect` updates.
- **Correct Behavior**: Import `SvelteMap` or `SvelteSet` from `"svelte/reactivity"` and instantiate directly without `$state()`.

---

### `[PF-SV-003]` Expecting Deep Reactivity on `$derived` Objects/Arrays (Occurrences: 1)

- **Trigger**: Mutating a property inside an object or array returned by `$derived(...)` or `$derived.by(...)`.
- **Wrong Behavior**: `$derived` returns objects/arrays as-is without deep `$state` proxying, so nested mutations do not propagate.
- **Correct Behavior**: Treat `$derived` outputs as immutable snapshots, or explicitly wrap with `$state` inside `$derived.by` in the rare case deep mutation is required.

---

### `[PF-SV-004]` Global Module `$state` Singletons in SSR Apps (Occurrences: 1)

- **Trigger**: Exporting a module-level `export const appState = new AppState()` containing `$state` fields in a server-rendered SvelteKit app.
- **Wrong Behavior**: Module-level state persists across requests on the server, leaking one user's data into another user's SSR response.
- **Correct Behavior**: Scope shared state to the component tree via `createContext` (client-only SPAs may still use module singletons when SSR is disabled).

---

### `[PF-SV-005]` Destructuring `{#each}` Items Before Mutation (Occurrences: 1)

- **Trigger**: Writing `{#each items as { id, count } (id)}` and binding `<input bind:value={count} />` or mutating `count`.
- **Wrong Behavior**: Destructured local variables break the reactive reference back to `items[i].count` (or trigger compiler errors).
- **Correct Behavior**: Keep the item reference intact (`{#each items as item (item.id)}`) and bind/mutate `item.count`.

---

### `[PF-SV-006]` Calling `playground-link` After Editing Workspace Files (Occurrences: 1)

- **Trigger**: Automatically generating or offering a Svelte Playground URL after writing `.svelte` files to the user's repository.
- **Wrong Behavior**: Violates official Svelte MCP guidance and adds noise when code already lives on disk.
- **Correct Behavior**: Only ask and call `playground-link` for standalone snippet requests, after explicit user confirmation, and **never** when code was written to project files.

---

### `[PF-SV-007]` `if (browser)` Inside `$effect` or `#key` Abuse (Occurrences: 1)

- **Trigger**: Guarding `$effect(() => { if (browser) ... })`, or wrapping a child component in `{#key value}` solely to re-run its `<script>` setup.
- **Wrong Behavior**: `if (browser)` is redundant dead code because `$effect` never runs on the server; `{#key}` unmounts and remounts every child DOM node on each change.
- **Correct Behavior**: Omit `if (browser)` inside `$effect`, and use `$derived(...)` inside the child component instead of `#key` remounting.
