# Advanced Svelte 5 Reactive, Async & DevTools Patterns

## Attachments (`{@attach}`, Svelte `5.29+`)

Attachments run in an effect when an element mounts or when reactive state read inside them updates, returning an optional cleanup callback.

### Factories, Inline, & Conditional Usage

```svelte
<script lang="ts">
  import type { Attachment } from "svelte/attachments";

  function tooltip(content: string): Attachment {
    return (element) => {
      const instance = tippy(element, { content });
      return () => instance.destroy();
    };
  }

  let text = $state("Hover message");
  let enabled = $state(true);
</script>

<!-- Conditional attachment -->
<button {@attach enabled && tooltip(text)}>Hover Me</button>

<!-- Inline attachment with nested $effect (canvas setup runs once; fill reruns on color) -->
<canvas {@attach (canvas) => {
  const ctx = canvas.getContext("2d");
  $effect(() => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });
}}></canvas>
```

### Component Forwarding, Re-Run Control & Action Interop

- **Component Forwarding**: `{@attach ...}` on a component creates a `Symbol`-keyed prop; spreading `{...props}` onto an inner element forwards all attachments.
- **Avoid Expensive Teardown**: Passing a getter (`{@attach setup(() => bar)}`) and reading `getBar()` inside a nested `$effect` keeps one-time setup from re-running when `bar` changes.
- **Utilities (`svelte/attachments`)**: Use `createAttachmentKey()` to attach programmatically inside spread objects, and `fromAction(action, () => params)` to convert legacy `use:action` libraries.

---

## Async Svelte (`experimental.async`, Svelte `5.36+`)

Enable `compilerOptions: { experimental: { async: true } }` in `svelte.config.js` or `vite.config.js` to use `await` at `<script>` top-level, inside `$derived(...)`, and in markup.

```svelte
<script lang="ts">
  import { fetchUser } from "$lib/api";
  let id = $state(1);
  let user = $derived(await fetchUser(id));
</script>

<svelte:boundary>
  <p>User: {user.name}</p>
  {#snippet pending()}
    <p>Loading...</p>
  {/snippet}
</svelte:boundary>
```

- **Synchronized Updates**: State updates tied to an `await` wait until async work resolves before updating the DOM so the UI never tears.
- **Concurrency & `await_waterfall`**: Independent `{await ...}` tags in markup run in parallel. Sequential top-level `await` statements in `<script>` run sequentially (and consecutive `$derived(await ...)` declarations trigger `await_waterfall` warnings).
- **Loading & Coordination**: `<svelte:boundary>` `pending` renders on initial mount; for subsequent updates use `$effect.pending()`, or `await tick(); ... await settled();` to await completion.
- **SSR & Error Handling**: Errors bubble to `<svelte:boundary>`. SSR uses `await render(App)` (boundaries with `pending` render the `pending` snippet during SSR).
- **Speculative Preloading (`fork`, `5.42+`)**: `const pending = fork(() => { open = true; })` preloads async work on hover/focus, then `pending.commit()` or `pending.discard()`.
- **Effect Order Change**: With `experimental.async: true`, block effects (`{#if}`, `{#each}`) run *before* `$effect.pre` in the same component.

---

## `hydratable` API

Prevents duplicate client-side fetching during SSR hydration and stabilizes random/time values:

```svelte
<script lang="ts">
  import { hydratable } from "svelte";
  const user = await hydratable("user-data", () => fetchUser());
</script>
```

- **Serialization**: Powered by `devalue` — supports `Map`, `Set`, `URL`, `BigInt`, and **Promises** in addition to JSON.
- **Library Key Prefixing**: Prefix keys with your library name to avoid collisions.
- **CSP (`nonce` vs. `hash`)**: `hydratable` injects an inline `<script>` in `<head>`. Pass `csp: { nonce }` (preferred for dynamic SSR) or `csp: { hash: true }` (static HTML) to `await render(App, { csp })` and mirror it in your `Content-Security-Policy` header.

---

## `createSubscriber` (`svelte/reactivity`, `5.7.0+`)

Integrates external event sources (`MediaQuery`, `WebSocket`, `ResizeObserver`) with ref-counted start/teardown:

```ts
import { createSubscriber } from "svelte/reactivity";
import { on } from "svelte/events";

export class MediaQuery {
  #query: MediaQueryList;
  #subscribe: () => void;

  constructor(query: string) {
    this.#query = window.matchMedia(`(${query})`);
    this.#subscribe = createSubscriber((update) => {
      const off = on(this.#query, "change", update);
      return () => off();
    });
  }

  get current() {
    this.#subscribe();
    return this.#query.matches;
  }
}
```

---

## Vite DevTools for Svelte (`@sveltejs/vite-devtools-svelte`)

Official Svelte 5 DevTools plugin for live component, reactivity, render, and SvelteKit route/`load` inspection — standalone at `/.svelte-devtools/` or inside the Vite DevTools dock, with MCP access.

- **Requirements**: `vite >= 8.3.5`, `svelte >= 5.46.4` (runes mode), optional `@sveltejs/kit >= 3.3.0`, optional `@vitejs/devtools >= 0.8.0`.
- **Setup (`vite.config.ts`)**:

  ```ts
  import { sveltekit } from "@sveltejs/kit/vite";
  import { svelteDevtools } from "@sveltejs/vite-devtools-svelte";
  import { defineConfig } from "vite";

  export default defineConfig({
    devtools: { apply: "serve" },
    plugins: [svelteDevtools(), sveltekit()]
  });
  ```
