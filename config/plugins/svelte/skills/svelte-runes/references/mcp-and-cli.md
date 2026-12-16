# `@sveltejs/mcp` & `svelte-check.mjs` CLI Reference

## 1. MCP Server Tools (Primary)

When the `svelte` plugin is enabled, `@sveltejs/mcp` exposes:

1. **`list-sections`**: Call first to discover all Svelte 5 and SvelteKit documentation sections and inspect their `use_cases`.
2. **`get-documentation`**: Fetch full documentation for all relevant sections before writing unfamiliar syntax.
3. **`svelte-autofixer`**: Run on every `.svelte` component you create or edit. Fix all reported `issues` and `suggestions` and re-run until clean.
4. **`playground-link`**: Only use for standalone snippet requests after explicit user confirmation — **never** after writing files to a workspace.

## 2. Unified Deterministic CLI (`scripts/svelte-check.mjs`)

Zero-dependency Node ESM CLI emitting structured JSON on `stdout` (`0` pass, `1` findings, `2` usage error):

```sh
node ~/.gemini/config/plugins/svelte/scripts/svelte-check.mjs lint <path> [--strict]
node ~/.gemini/config/plugins/svelte/scripts/svelte-check.mjs autofix <path> [--async] [--concurrency 4]
node ~/.gemini/config/plugins/svelte/scripts/svelte-check.mjs scaffold <Name> --kind <component|store|context|dialog|select|portal> --out <dir>
node ~/.gemini/config/plugins/svelte/scripts/svelte-check.mjs audit-config <workspace>
```
