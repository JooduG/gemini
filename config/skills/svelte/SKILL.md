---
name: svelte
description: >-
  Svelte 5 runesmithing, reactive state classes, snippets, attachments, async
  boundaries, and MCP autofixing. Use when creating, refactoring, or auditing
  .svelte, .svelte.js, or .svelte.ts files, using $state/$derived/$effect/$props,
  Bits UI primitives, or Svelte 5 View Transitions. Do NOT use for non-UI engine
  utilities, standalone Tailwind v4 CSS configs (use `tailwind`), or generic
  browser DOM/CSS APIs (use `modern-web-guidance`).
---

# Svelte 5 Architecture & Runes

## 1. Mandatory Pre-Flight & Pitfalls

- **Read Co-Located Scar Tissue First**: Inspect [PITFALLS.md](./PITFALLS.md) before authoring or auditing `.svelte`, `.svelte.js`, or `.svelte.ts` files (`[PF-SV-001]`–`[PF-SV-007]`).
- **Match Host Language**: Use `<script lang="ts">` with typed `$props()` and `Snippet<[T]>` in TypeScript and greenfield projects; use plain JavaScript + JSDoc in existing JS-only repositories.
- **Opt-In Stack Primitives**: Use [Bits UI](./references/bits-ui-catalog.md) for accessible dialogs, popovers, and selects in projects using Bits UI; use [Limbo-Portal](./references/view-transitions-guide.md) when preserving live DOM state across View Transitions.

## 2. Bright-Line Constraints

- **Zero Legacy Svelte 4**: Never write `export let`, `$:`, `<slot>`, `$$slots`, `<svelte:fragment>`, `createEventDispatcher`, `<svelte:component>`, `<svelte:self>`, `on:<event>`, `class:`, `writable`/`readable` stores, or `use:action` when `{@attach}` applies.
- **Props Are Reactive**: Never snapshot a prop in a plain `let` (`let color = type === ...`); derive it with `$derived(...)`.
- **Shallow `$derived` Objects**: `$derived` does not deeply proxy returned objects or arrays. Use `$state` inside `$derived.by` only in rare cases requiring deep mutation.
- **No State Mutation or `if (browser)` in `$effect`**: Effects never run during SSR. Never guard `$effect` with `if (browser)` and never use `$effect` to synchronize derived state.
- **Avoid `#key` for Script Re-Runs**: `#key` destroys and remounts its entire subtree. Use `$derived` for reactive re-computation instead.
- **Global Listeners & Unique IDs**: Use `<svelte:window>` / `<svelte:document>` instead of `onMount`/`$effect` listeners, and `$props.id()` for unique DOM IDs.
- **SSR-Safe Context**: Prefer `createContext` over `setContext`/`getContext`, and avoid global module `$state` singletons in SSR apps to prevent cross-user leaks.
- **Styling & Tailwind Boundary**: Use native Svelte 5 `class={{ active: is_active }}` or `class={['base', cond && 'mod']}` (zero `clsx`/`cn()`). Use `style:--var={val}`, `<Child --var="val" />`, and `:global { ... }` strictly for runtime JS values and third-party scoped overrides; defer static `@theme` tokens and utilities to `/tailwind`.
- **Playground Link Policy**: Only call `playground-link` after explicit user confirmation, and **never** when code was written to project files.

## 3. `$effect` Escape-Hatch Routing

| Need | Use Instead of `$effect` |
| :--- | :--- |
| Sync DOM element to external library | `{@attach ...}` ([advanced-reactive-patterns.md](./references/advanced-reactive-patterns.md)) |
| Respond to user input or transform bindings | Event handlers (`onclick`) or `bind:value={get, set}` |
| Debug reactive state changes or trace triggers | `$inspect(...)` / `$inspect.trace(label)` |
| Subscribe to external browser/network events | `createSubscriber` from `svelte/reactivity` |

## 4. Execution & MCP Verification Loop

1. **Discover Docs First**: Call `list-sections` (inspect `use_cases`) then `get-documentation` for all relevant topics before writing unfamiliar syntax ([documentation-index.md](./references/documentation-index.md)).
2. **Build with Runes & Snippets**: Define inputs via `$props()`, reusable markup via `{#snippet}` / `{@render}`, and shared state via `.svelte.ts`/`.svelte.js` classes or `createContext`.
3. **Autofix Until Clean**: Run `svelte-autofixer` (MCP tool or `node ~/.gemini/config/skills/svelte/scripts/svelte-autofix.js <path>`) until zero `issues` and zero `suggestions` remain.

## 5. Counter-Rationalization Table

| Excuse | Operational Reality |
| :--- | :--- |
| *"I'll use a Svelte 4 store for shared state."* | Stores bypass fine-grained rune tracking. Use `.svelte.ts`/`.svelte.js` `$state` classes or `createContext`. |
| *"Let's read the value from the DOM element."* | DOM scraping desynchronizes state. Use `$state` or `$bindable` as the single source of truth. |
| *"I'll compute this in `$effect` on prop change."* | Causes extra render ticks and stale frames. Use `$derived(...)` directly. |
| *"A native `Map` inside `$state()` is reactive."* | Native `Map`/`Set` are not proxied. Use `SvelteMap` / `SvelteSet` from `svelte/reactivity`. |
| *"This component is trivial; skip `svelte-autofixer`."* | Subtle reactivity and a11y bugs slip through. Run `svelte-autofixer` on every component pass. |

## 6. Reference, Script & Template Map (1-Hop)

- **Empirical Scar Tissue**: [PITFALLS.md](./PITFALLS.md)
- **Core Syntax & Migration Matrix**: [references/svelte5-cheat-sheet.md](./references/svelte5-cheat-sheet.md)
- **Attachments, Async Svelte, `hydratable`, `createSubscriber` & Vite DevTools**: [references/advanced-reactive-patterns.md](./references/advanced-reactive-patterns.md)
- **MCP Section Index & CLI Flags**: [references/documentation-index.md](./references/documentation-index.md)
- **Writable `svelte-file-editor` Subagent Recipe**: [references/svelte-file-editor.md](./references/svelte-file-editor.md)
- **Upstream Autofixer Issue Workflow**: [references/mcp-feedback-workflow.md](./references/mcp-feedback-workflow.md)
- **Opt-In Bits UI v1 Catalog**: [references/bits-ui-catalog.md](./references/bits-ui-catalog.md)
- **Opt-In Limbo-Portal View Transitions**: [references/view-transitions-guide.md](./references/view-transitions-guide.md)
- **Scripts**: [scripts/svelte-autofix.js](./scripts/svelte-autofix.js), [scripts/audit-svelte.js](./scripts/audit-svelte.js), [scripts/forge-svelte.js](./scripts/forge-svelte.js)
- **Templates**: [templates/Component.svelte](./templates/Component.svelte), [templates/store.svelte.ts](./templates/store.svelte.ts), [templates/BitsDialog.svelte](./templates/BitsDialog.svelte), [templates/BitsSelect.svelte](./templates/BitsSelect.svelte), [templates/Limbo.svelte](./templates/Limbo.svelte), [templates/Portal.svelte](./templates/Portal.svelte), [templates/portal-registry.svelte.ts](./templates/portal-registry.svelte.ts)
