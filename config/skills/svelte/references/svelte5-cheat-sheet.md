# Svelte 5 Core Reactivity & Syntax Reference

## Core Runes

### `$state`, `$state.raw`, & `$state.snapshot`

- `$state(initialValue)`: Deeply reactive proxy for objects and arrays; mutating nested properties triggers targeted UI updates. Use plain variables for values that do not drive UI/effects.
- `$state.raw(initialValue)`: Shallow reactive state that triggers only on reassignment (`value = newObj`), avoiding proxy overhead for large immutable payloads (e.g., API responses).
- `$state.snapshot(state)`: Returns an unproxied deep clone for external serialization or passing to non-reactive APIs.
- **Collections**: Never wrap native `Map` or `Set` in `$state()`; import `SvelteMap` / `SvelteSet` from `"svelte/reactivity"`.

### `$derived` & Direct Reassignment

- `$derived(expression)`: Synchronous computed signal (takes an expression, not a function).
- `$derived.by(() => { ... })`: For multi-statement computations, loops, or local variables.
- **Shallow Return Value**: Objects or arrays returned from `$derived` are **not** made deeply reactive. Wrap with `$state` inside `$derived.by` only in rare cases needing nested mutation.
- **Writable Deriveds**: Derived values can be reassigned directly (e.g., optimistic UI). The override persists until any upstream dependency changes, at which point it resets:

  ```svelte
  <script lang="ts">
    let { post } = $props();
    let likes = $derived(post.likes);

    async function handleLike() {
      likes += 1;
      try { await post.like(); } catch { likes -= 1; }
    }
  </script>
  ```

### `$effect`, `$effect.pre`, & `$inspect`

- `$effect(() => { ... })`: Escape hatch for DOM/external side-effects. Do not mutate state inside effects, and **never** wrap `$effect` in `if (browser)` (effects never run during SSR).
- `$effect.pre(() => { ... })`: Runs *before* DOM updates are flushed.
- `$inspect(value)`: Dev-only logger (noop in production) with `.with((type, ...vals) => ...)`.
- `$inspect.trace(label?)` (`5.14+`): Must be the first statement of an `$effect` or `$derived.by` body to log which reactive dependency triggered re-execution.

### `$props`, `$props.id()`, & `$bindable`

- **Treat Props as Reactive**: Values derived from props must use `$derived(...)`, never plain `let x = prop`:

  ```ts
  let { type } = $props();
  let color = $derived(type === "danger" ? "red" : "green"); // Updates if `type` changes
  ```

- `$props.id()`: Generates a unique, SSR-safe ID per component instance (`const uid = $props.id()`).
- `$bindable(defaultVal)`: Marks a prop eligible for two-way binding (`bind:value`).

---

## Global Events & `#key` Cost

- **Global Listeners**: Use `<svelte:window onkeydown={...} />` and `<svelte:document onvisibilitychange={...} />` instead of `onMount` or `$effect`.
- **`#key` Warning**: `{#key expr}` destroys and remounts its entire subtree when `expr` changes. Use it only when intentional remounting/transitions are required — never to force child `<script>` logic to re-run (use `$derived` instead).

---

## Keyed `{#each}` & Function Bindings

### Keyed `{#each}` Blocks

Always supply a unique primitive key (prefer IDs over array indexes):

```svelte
{#each items as item (item.id)}
  <li>{item.name}</li>
{/each}
```

- **Destructuring vs. Mutation**: Avoid destructuring (`{#each items as { id, count } (id)}`) if you need to mutate or bind (`bind:value={item.count}`). Keep `item` intact.

### Function Bindings (`bind:property={get, set}`) (`5.9.0+`)

```svelte
<input bind:value={() => value, (v) => (value = v.toLowerCase())} />
<div bind:clientWidth={null, (w) => (width = w)}></div>
```

---

## Styling & Tailwind Boundary

- **Dynamic `class` Syntax**: Use native object or array syntax (`class={{ active: is_active }}` or `class={['base', is_active && 'active']}`), never `clsx` or `cn()`.
- **Static Design Tokens**: Defer `@theme` tokens, OKLCH palettes, and utility styling to `/tailwind`.
- **Runtime JS CSS Variables**: Use `style:--columns={columns}` for dynamic JS values in `<style>`, and `<Child --color="red" />` to theme child components via CSS custom properties.
- **Third-Party Overrides**: When custom properties are unavailable (e.g., library components), scope overrides with block `:global`:

  ```svelte
  <div><ThirdPartyChild /></div>
  <style>
    div :global {
      h1 { color: red; }
    }
  </style>
  ```

---

## Context (`createContext`) vs. Module State

- In SSR apps (e.g., SvelteKit), avoid exporting mutable module-level `$state` singletons that could leak across user requests.
- Prefer `createContext` (`5.40+`) over `setContext`/`getContext` for key-free type safety:

  ```ts
  import { createContext } from "svelte";
  export const [getUserContext, setUserContext] = createContext<User>();
  ```

---

## Snippets & `{@render}`

- **Scope & Parameters**: Snippets are lexically scoped to their siblings/children and support defaults and destructuring (no rest `...args` parameters). Top-level snippets are accessible inside `<script>`.
- **Recursive Snippets**: Snippets may call themselves or sibling snippets (`{@render countdown(n - 1)}`).
- **Explicit vs. Implicit Props**: Pass snippets explicitly (`<Table {header} {row} />`) or declare `{#snippet header()}` directly inside `<Table>...</Table>`. Non-snippet inner markup becomes the implicit `children` prop (avoid naming unrelated props `children`).
- **Optional & Dynamic Rendering**: Use `{@render children?.()}`, `{#if children}...{:else}...{/if}`, or `{@render (cond ? a : b)()}`.
- **Typing & Generics**: Type snippets with `Snippet<[Arg1, Arg2]>` and `<script lang="ts" generics="T">`:

  ```svelte
  <script lang="ts" generics="T">
    import type { Snippet } from "svelte";
    let { data, row }: { data: T[]; row: Snippet<[T]> } = $props();
  </script>
  ```

- **Exporting Snippets (`5.5.0+`)**: Top-level snippets that do not reference component `<script>` state can be exported from `<script module>`.
- **Programmatic Snippets**: Use `createRawSnippet` for advanced imperative DOM cases.

---

## Svelte 4 -> Svelte 5 Migration Matrix

| Legacy Svelte 4 Pattern | Modern Svelte 5 Replacement |
| :--- | :--- |
| `export let title = "Default"` / `$$props` / `$$restProps` | `let { title = "Default", ...rest } = $props()` |
| `$: double = count * 2` | `let double = $derived(count * 2)` |
| `$: { console.log(count); }` | `$effect(() => { console.log(count); })` |
| `<slot name="header" />` / `$$slots` / `<svelte:fragment>` | `{#snippet header()}` + `{@render header()}` |
| `on:click={handleClick}` | `onclick={handleClick}` |
| `createEventDispatcher()` | Callback props (`let { onsubmit } = $props()`) |
| `<svelte:component this={Comp} />` | `<Comp />` |
| `<svelte:self />` | `import Self from "./ThisComponent.svelte"` + `<Self />` |
| `writable(0)` / `readable()` | `.svelte.ts` / `.svelte.js` `$state` class (or `createContext`) |
| `use:action` | `{@attach ...}` (or `fromAction` wrapper) |
| `class:active={isActive}` | `class={{ active: isActive }}` |
| Custom ID counters | `$props.id()` |
