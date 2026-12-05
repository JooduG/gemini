---
name: tailwind
description: Framework-agnostic Tailwind CSS v4 design systems, CSS-first @theme tokens, OKLCH palettes, native state variants, and utility composition. Use when configuring Tailwind v4 @theme/@utility/@custom-variant/@reference blocks, replacing manual CSS selectors or media queries with native v4 utilities, or migrating v3 configs. Do NOT use for plain HTML/CSS/DOM without Tailwind (use modern-web-guidance), Svelte 5 reactive state or component APIs (use svelte-runes), or project-specific visual token pipelines (use local design when present).
---

# Tailwind CSS v4 Design Systems

> [!IMPORTANT]
> Read [PITFALLS.md](./PITFALLS.md) before authoring custom `@utility` rules, Svelte/Vue `<style>` blocks, or dynamic class bindings.

## 1. Core Invariants

1. **CSS-First Configuration**: Target Tailwind CSS v4 (`@import "tailwindcss";` and `@theme`). Never create `tailwind.config.js`/`.ts` or legacy `@tailwind base/components/utilities` directives in v4 projects.
2. **Utilities First, Raw CSS Only Where Earned**: Prefer native Tailwind v4 utilities and state variants over scoped `<style>` blocks, inline `style:` declarations, or arbitrary `[&...]` selectors. Reserve raw CSS or `@utility` blocks for genuinely non-utility features (multi-color `color-mix()` blends, `::view-transition-*`, XOR masks, named grid track templates, complex multi-stop `@keyframes`).
3. **Zero `@apply` Sprawl**: Compose utilities in markup or extract a component. Inside `@utility`, write standard CSS declarations rather than chaining `@apply` unless reusing another custom utility.
4. **Framework-Agnostic Class Binding**: In Svelte 5, use native array/object class expressions (`class={["base", is_active && "bg-primary"]}`)—never import `clsx` or `cn()`. In React/JSX projects, use `clsx`/`tailwind-merge` only if already installed in `package.json`.
5. **Token-Driven Color & Opacity**: Map semantic `--color-*` tokens in `@theme` using OKLCH. Never hardcode raw hex values in components, and use native `/opacity` modifiers (`bg-signature/16`, `border-signature/30`) instead of hand-writing `color-mix(..., transparent)`.

## 2. Stop Writing OG CSS (Tailwind v4 Native Replacements)

| Legacy / Manual CSS Pattern | Native Tailwind v4 Equivalent |
| :--- | :--- |
| `color-mix(in oklch, var(--color-x) 30%, transparent)` | `bg-x/30`, `border-x/30`, `text-x/30` |
| `style:z-index="var(--z-tooltip)"` or `bg-[var(--x)]` | Parentheses shorthand: `z-(--z-tooltip)`, `bg-(--x)`, `bg-(image:--noise-url)`, `backdrop-blur-(--blur-mist)` |
| `[data-active]`, `[data-state="open"]`, `[aria-disabled="true"]` | `data-active:` (existence), `data-[state=open]:`, `group-data-[expanded=true]/name:`, `aria-disabled:` |
| `@media (pointer: coarse)` / `@media (hover: hover)` | `pointer-coarse:` / `pointer-fine:` (note: v4 `hover:` already gates behind `@media (hover: hover)` automatically) |
| `@media (prefers-reduced-motion: reduce)` | `motion-reduce:animate-none` / `motion-safe:` |
| `@container` blocks & container plugin | Built-in `@container` + `@sm:`, `@md:`, `@max-md:`, `@min-[475px]:` |
| `:has(...)`, `:not(...)`, ancestor state | `has-checked:`, `not-disabled:`, `in-data-open:` |
| `[popover]:popover-open` + `@starting-style` CSS | `open:` + `starting:open:opacity-0` + `transition-discrete` |
| `style="text-shadow: none;"` / auto-growing textarea | `text-shadow-none`, `text-shadow-*`, `field-sizing-content` |
| `w-10 h-10` / `min-h-screen` | `size-10` / `min-h-dvh` |
| Scoped `<style>` using `@variant` or `@apply` | Add `@reference "../app.css";` at top of `<style>` (zero duplicate CSS output) |

## 3. Token & Dynamic Styling Rules

- **Token Hierarchy**: `Foundations (oklch(...))` -> `Semantic @theme (--color-primary)` -> `Utility (bg-primary/20)`.
- **Per-Instance Runtime Values**: When a value changes per entity or item at runtime, bind a CSS custom property on the container (`style:--color-signature={color}` or `style={{ '--color-signature': color }}`) and consume it with static Tailwind utilities (`text-signature`, `border-signature/30`). Never interpolate dynamic class names (`bg-${color}`).
- **Theme Modifiers**: Use `@theme inline` when referencing external CSS variables, `@theme static` when variables must emit even if unused, and `--<namespace>-*: initial;` to lock down default scales.

## 4. Reference Manual (1-Hop)

- **Tailwind v4 CSS Directives, Variants, `@starting-style`, & Migration Checklist**: See [references/v4-patterns.md](./references/v4-patterns.md).
