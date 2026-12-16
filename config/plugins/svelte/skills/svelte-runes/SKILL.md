---
name: svelte-runes
description: >-
  Svelte 5 runesmithing, reactive state classes, snippets, attachments, async
  boundaries, and @sveltejs/mcp autofixing. Use when creating, refactoring, or
  auditing .svelte, .svelte.ts, or .svelte.js files, using $state/$derived/$effect/
  $props, or when the user asks to "fix this Svelte component", "migrate to runes",
  or "check Svelte 5 reactivity". Do NOT use for Bits UI v1 overlays or View
  Transitions (use `svelte-ui-craft`), post-correction issue filing (use
  `svelte-feedback`), standalone Tailwind v4 CSS configs (use `tailwind`), or
  generic browser DOM/CSS APIs (use `modern-web-guidance`).
---

# Svelte 5 Runes & Architecture

## 1. Mandatory Pre-Flight & Pitfalls

- **Read Scar Tissue First**: Inspect [PITFALLS.md](./PITFALLS.md) before authoring, refactoring, or auditing `.svelte`, `.svelte.ts`, or `.svelte.js` files (`[PF-SV-001]`–`[PF-SV-007]`).
- **Match Host Language**: Use `<script lang="ts">` with typed `$props()` and `Snippet<[T]>` in TypeScript and greenfield projects; use plain JavaScript + JSDoc in existing JS-only repositories.
- **Zero Legacy Svelte 4**: Never emit `export let`, `$:`, `<slot>`, `$$props`, `$$restProps`, `$$slots`, `<svelte:fragment>`, `on:<event>`, `class:`, `createEventDispatcher`, `<svelte:component>`, `<svelte:self>`, or `writable`/`readable`/`derived` stores.

## 2. Bright-Line Reactivity Invariants

- **Props Are Reactive**: Never snapshot a prop in a plain `let` (`let color = type === ...`); derive it with `$derived(...)` so updates propagate.
- **Shallow `$derived` Objects**: `$derived` does not deeply proxy returned objects or arrays; treat them as immutable snapshots.
- **Collections**: Never wrap native `Map`/`Set` in `$state()`; import `SvelteMap`/`SvelteSet` from `"svelte/reactivity"`.
- **No `$effect` Sync or `if (browser)`**: Effects never run during SSR. Never guard `$effect` with `if (browser)`, and never use `$effect` to synchronize derived state.
- **Avoid `#key` for Script Re-Runs**: `#key` destroys and remounts its entire DOM subtree; use `$derived` for reactive re-computation instead.
- **Global Listeners & Unique IDs**: Use `<svelte:window>` / `<svelte:document>` instead of `onMount`/`$effect` listeners, and `$props.id()` for SSR-safe unique DOM IDs.
- **SSR-Safe Context**: Prefer `createContext` over `setContext`/`getContext`, and avoid global module `$state` singletons in SSR apps to prevent cross-user leaks.
- **Styling & Tailwind Boundary**: Use native Svelte 5 `class={{ active: is_active }}` or `class={['base', cond && 'mod']}` (never `clsx`/`cn()`). Defer static `@theme` tokens to `tailwind`.
- **Playground Link Policy**: Only call `playground-link` after explicit user confirmation, and **never** when code was written to project files.

## 3. Operating Modes & Verification Loop

### Build Mode (New Components & State)

1. **Discover Docs First**: Call `@sveltejs/mcp` `list-sections` (inspect `use_cases`), then `get-documentation` for relevant topics before writing unfamiliar Svelte 5 syntax.
2. **Author Idiomatically**: Use `$props()`, `{#snippet}`/`{@render}`, `{@attach}`, and `.svelte.ts`/`.svelte.js` `$state` classes or `createContext`.
3. **Verify Until Clean**: Run `svelte-autofixer` on every edited `.svelte` file and loop until zero `issues` and zero `suggestions` remain.

### Refactor / Audit Mode (Existing Code)

1. **Inspect & Classify**: Check `PITFALLS.md` and scan for Svelte 4 syntax, `$effect` misuse, and prop snapshots.
2. **Apply Minimal Fixes**: Migrate to runes, callback props, and snippets without breaking host conventions.
3. **Verify Until Clean**: Re-run `svelte-autofixer` until exit `0` with zero issues and zero suggestions.

## 4. Gotchas

- **Respect Host Conventions**: Existing project aliases, TypeScript/JSDoc style, and linter rules win over bundled starter templates.
- **No `clsx`/`cn()` Clichés**: Native Svelte 5 `class` objects/arrays handle conditional classes without external helpers.
- **`$effect` Escape-Hatch Routing**: Use `{@attach ...}` for DOM-library sync, event handlers or `bind:value={get, set}` for input transforms, `$inspect.trace()` for debugging, and `createSubscriber` for external event sources.

## 5. Reference, Asset & Example Map (1-Hop)

- **Empirical Scar Tissue**: [PITFALLS.md](./PITFALLS.md) — read before any `.svelte`/`.svelte.ts`/`.svelte.js` edit.
- **Core Runes, Snippets, Context & S4->S5 Matrix**: [references/runes-and-syntax.md](./references/runes-and-syntax.md) — open when writing or migrating core runes, snippets, or `createContext`.
- **Attachments, Async Svelte, `hydratable`, `createSubscriber` & DevTools**: [references/async-attachments-devtools.md](./references/async-attachments-devtools.md) — open when using `{@attach}`, `experimental.async`, `fork`, or SSR `hydratable`.
- **MCP & CLI Autofixer Guide**: [references/mcp-and-cli.md](./references/mcp-and-cli.md) — open when `@sveltejs/mcp` tools are unavailable or running batch CLI checks.
- **Writable Subagent Recipe**: [references/writable-subagent-recipe.md](./references/writable-subagent-recipe.md) — open when delegating single-file `.svelte` edits via `define_subagent`.
- **Starter Templates & Configs**: [assets/templates/Component.svelte](./assets/templates/Component.svelte), [assets/templates/store.svelte.ts](./assets/templates/store.svelte.ts), [assets/templates/context.svelte.ts](./assets/templates/context.svelte.ts), [assets/configs/svelte.config.js](./assets/configs/svelte.config.js), [assets/configs/eslint.svelte.js](./assets/configs/eslint.svelte.js), [assets/configs/stylelint.svelte.cjs](./assets/configs/stylelint.svelte.cjs).
- **Golden Examples**: [examples/CounterCard.ts.svelte](./examples/CounterCard.ts.svelte), [examples/FilterList.js.svelte](./examples/FilterList.js.svelte).
