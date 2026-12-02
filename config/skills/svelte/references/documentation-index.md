# Svelte 5 & SvelteKit MCP Documentation Discovery

## Dynamic Discovery First

Always discover available sections dynamically before writing unfamiliar Svelte 5 or SvelteKit code:

1. Call `list-sections` (MCP tool or `npx @sveltejs/mcp list-sections`).
2. Inspect `title`, `use_cases`, and `path` to identify **all** relevant sections.
3. Fetch them in a single call via `get-documentation`:
   - MCP: `get-documentation` with section names/paths.
   - CLI: `npx @sveltejs/mcp get-documentation "<section1>,<section2>"`

## `svelte-autofixer` CLI Reference

```powershell
# File validation (match exact svelte semver from package.json)
npx @sveltejs/mcp svelte-autofixer ./src/lib/Component.svelte --svelte-version 5.46.4

# With experimental.async enabled
npx @sveltejs/mcp svelte-autofixer ./src/lib/Component.svelte --svelte-version 5.46.4 --async

# Inline code (escape $ as \$ in shell)
npx @sveltejs/mcp svelte-autofixer '<script>let count = \$state(0);</script>'
```

Or run the workspace batch wrapper:

```powershell
node ~/.gemini/config/skills/svelte/scripts/svelte-autofix.js [path] [--async]
```

## Curated Section Paths

### Core Reactivity & Templates

- `svelte/overview`, `svelte/what-are-runes`
- `svelte/$state`, `svelte/$derived`, `svelte/$effect`, `svelte/$props`, `svelte/$bindable`, `svelte/$inspect`
- `svelte/snippet`, `svelte/@render`, `svelte/@attach`, `svelte/context`, `svelte/await-expressions`, `svelte/hydratable`

### SvelteKit & CLI

- `kit/routing`, `kit/load`, `kit/form-actions`, `kit/state-management`, `kit/hooks`, `kit/shallow-routing`
- `cli/sv-create`, `cli/sv-add`, `cli/sv-check`, `cli/sv-migrate`
