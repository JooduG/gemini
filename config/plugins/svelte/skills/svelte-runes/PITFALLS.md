# Svelte 5 Known Pitfalls & Failure Parables

> **Tier 2 Empirical Scar Tissue**: Read this ledger before authoring, refactoring, or auditing `.svelte`, `.svelte.js`, or `.svelte.ts` files. Entries reaching 4–5 occurrences graduate into `scripts/lib/rules-engine.mjs`.

---

## Pitfalls

### `[PF-SV-001]` Non-Reactive Prop Snapshot (Occurrences: 1)

- **Trigger**: Computing a local variable directly from a `$props()` field at script top-level.
- **Wrong Behavior**: Component script runs once on mount; `color` never updates when the parent passes a new `type` prop.

  ```ts
  // Bad
  let { type } = $props();
  let color = type === "danger" ? "red" : "green";
  ```

- **Correct Behavior**: Wrap prop-dependent computations in `$derived(...)`.

  ```ts
  // Good
  let { type } = $props();
  let color = $derived(type === "danger" ? "red" : "green");
  ```

---

### `[PF-SV-002]` Native `Map` / `Set` Inside `$state()` (Occurrences: 1)

- **Trigger**: Storing a native `new Map()` or `new Set()` in a `$state()` field and calling `.set()`, `.delete()`, or `.add()`.
- **Wrong Behavior**: Svelte 5 `$state` proxies plain objects and arrays, not built-in `Map`/`Set` instances; mutations silently fail to trigger updates.

  ```ts
  // Bad
  let selected = $state(new Set<string>());
  ```

- **Correct Behavior**: Import `SvelteMap` or `SvelteSet` from `"svelte/reactivity"` and instantiate directly without `$state()`.

  ```ts
  // Good
  import { SvelteSet } from "svelte/reactivity";
  let selected = new SvelteSet<string>();
  ```

---

### `[PF-SV-003]` Expecting Deep Reactivity on `$derived` Objects/Arrays (Occurrences: 1)

- **Trigger**: Mutating a property inside an object or array returned by `$derived(...)` or `$derived.by(...)`.
- **Wrong Behavior**: `$derived` returns objects/arrays as-is without deep `$state` proxying, so nested mutations do not propagate.

  ```ts
  // Bad
  let summary = $derived({ count: items.length });
  summary.count += 1;
  ```

- **Correct Behavior**: Treat `$derived` outputs as immutable snapshots, or use writable `$derived` reassignment on primitives/references.

  ```ts
  // Good
  let count = $derived(items.length);
  ```

---

### `[PF-SV-004]` Global Module `$state` Singletons in SSR Apps (Occurrences: 1)

- **Trigger**: Exporting a module-level `export const appState = new AppState()` containing `$state` fields in a server-rendered SvelteKit app.
- **Wrong Behavior**: Module-level state persists across requests on the server, leaking one user's data into another user's SSR response.

  ```ts
  // Bad (in SSR/SvelteKit)
  export const appState = new AppState();
  ```

- **Correct Behavior**: Scope shared state to the component tree via `createContext` (client-only SPAs with SSR disabled may use module singletons).

  ```ts
  // Good
  import { createContext } from "svelte";
  export const [getAppState, setAppState] = createContext<AppState>();
  ```

---

### `[PF-SV-005]` Destructuring `{#each}` Items Before Mutation (Occurrences: 1)

- **Trigger**: Destructuring `{#each items as { id, count } (id)}` and binding `<input bind:value={count} />` or mutating `count`.
- **Wrong Behavior**: Destructured local variables break the reactive reference back to `items[i].count` (or trigger compiler errors).

  ```svelte
  <!-- Bad -->
  {#each items as { id, count } (id)}
    <input bind:value={count} />
  {/each}
  ```

- **Correct Behavior**: Keep the item reference intact (`{#each items as item (item.id)}`) and bind/mutate `item.count`.

  ```svelte
  <!-- Good -->
  {#each items as item (item.id)}
    <input bind:value={item.count} />
  {/each}
  ```

---

### `[PF-SV-006]` Calling `playground-link` After Editing Workspace Files (Occurrences: 1)

- **Trigger**: Automatically generating or offering a Svelte Playground URL after writing `.svelte` files to the user's repository.
- **Wrong Behavior**: Violates official Svelte MCP guidance and adds noise when code already lives on disk.
- **Correct Behavior**: Only ask and call `playground-link` for standalone snippet requests, after explicit user confirmation, and **never** when code was written to project files.

---

### `[PF-SV-007]` `if (browser)` Inside `$effect` or `#key` Abuse (Occurrences: 1)

- **Trigger**: Guarding `$effect(() => { if (browser) ... })`, or wrapping a child component in `{#key value}` solely to re-run its `<script>` setup.
- **Wrong Behavior**: `if (browser)` is redundant dead code because `$effect` never runs on the server; `{#key}` unmounts and remounts every child DOM node on each change.

  ```svelte
  <!-- Bad -->
  <script>
    $effect(() => { if (browser) console.log(id); });
  </script>
  {#key id}<Child {id} />{/key}
  ```

- **Correct Behavior**: Omit `if (browser)` inside `$effect`, and use `$derived(...)` inside the child component instead of `#key` remounting.

  ```svelte
  <!-- Good -->
  <script>
    $effect(() => { console.log(id); });
  </script>
  <Child {id} />
  ```

### `$effect` calling `$state`-mutating `init()` + cleanup (`effect_update_depth_exceeded`)

- **Trigger**: Calling a boot/init function that reads and mutates `$state` inside a Svelte 5 `$effect` with a teardown cleanup.
- **Wrong Behavior**: `$effect` tracks the `$state` reads, immediately re-runs cleanup on the first write, and enters an infinite synchronous `effect_update_depth_exceeded` loop.
- **Correct Behavior**: Use `onMount` (never tracks reactive dependencies) or wrap the call in `untrack()` for one-time mount/teardown lifecycles.
- _(Occurrences: 1)_
