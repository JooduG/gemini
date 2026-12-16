# Svelte 5 Plugin Invariants & Routing

Enforce these invariants in `.svelte`, `.svelte.ts`, and `.svelte.js` files while the Svelte 5 plugin is enabled:

- **Zero Svelte 4 Legacy**: Never emit `export let`, `$:`, `<slot>`, `$$props`, `$$restProps`, `$$slots`, `<svelte:fragment>`, `on:<event>`, `class:`, `createEventDispatcher`, `<svelte:component>`, `<svelte:self>`, or `svelte/store` (`writable`/`readable`/`derived`). Use Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`, `$bindable`), `{#snippet}`/`{@render}`, `{@attach}`, and `SvelteMap`/`SvelteSet`.
- **Authoritative Docs & Verifier**: Prefer `@sveltejs/mcp` (`list-sections` -> `get-documentation`) over `context7` for Svelte 5 / SvelteKit questions, and run `svelte-autofixer` on every edited `.svelte` file until zero issues and zero suggestions remain.
- **Playground Policy**: Never call `playground-link` after writing workspace files; offer it only for standalone snippets with explicit confirmation.
- **Skill Routing**:
  - `svelte-runes`: Core Svelte 5 / SvelteKit components, runes, state classes, async, attachments, and MCP/CLI autofixing.
  - `svelte-ui-craft`: Opt-in Bits UI v1 headless primitives, accessible overlays, and Limbo-Portal View Transitions.
  - `svelte-feedback`: Post-correction epistemic curator (`PITFALLS.md`) and upstream `sveltejs/ai-tools` autofixer issue filer (only after a user corrects a Svelte/SvelteKit mistake).
