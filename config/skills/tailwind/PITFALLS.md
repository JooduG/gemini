# Tailwind CSS v4 Known Pitfalls & Failure Parables

> **Tier 2 Empirical Scar Tissue**: Review before editing `@theme` blocks, custom utilities, Svelte/Vue `<style>` tags, or dynamic class bindings.

## Failure Parables

### `[PF-001]` Scoped Component `<style>` Fails on `@apply` / `@variant` Without `@reference` (Occurrences: 1)

- **Trigger**: Using `@apply`, `@variant`, or theme tokens inside a Svelte or Vue component `<style>` block under Tailwind v4.
- **Wrong Behavior (Root Cause)**: Tailwind v4 processes component `<style>` blocks in isolation without automatically injecting the main CSS bundle, causing build errors or unresolved utilities/variants; importing the full stylesheet duplicates output CSS.
- **Correct Behavior (Prevention Rule)**: Add `@reference "../path/to/app.css";` (pointing to the stylesheet containing `@import "tailwindcss";` and `@theme`) at the top of the `<style>` block so theme values and variants resolve with zero duplicated CSS output.

### `[PF-002]` Dynamic Class Interpolation Breaks Static Scanning (Occurrences: 1)

- **Trigger**: Constructing Tailwind utilities dynamically via template strings (e.g., `` `bg-${color}/20` `` or `` `grid-cols-${count}` ``).
- **Wrong Behavior (Root Cause)**: Tailwind's Rust/Oxide scanner extracts literal class tokens from source files statically; dynamically concatenated fragments are never emitted into the compiled stylesheet.
- **Correct Behavior (Prevention Rule)**: Map finite variants through a static lookup object (`{ primary: "bg-primary", danger: "bg-red" }`) or pass unbounded runtime values via an inline CSS custom property (`style:--accent={color}`) consumed by a static utility (`bg-(--accent)` or `border-accent/30`).

### `[PF-003]` `starting:` Transitions Silently Skip on `display: none` Elements (Occurrences: 1)

- **Trigger**: Animating a `<dialog>`, `[popover]`, or `hidden`-toggled element with `starting:opacity-0` / `starting:scale-95`.
- **Wrong Behavior (Root Cause)**: Without `transition-behavior: allow-discrete`, browsers snap `display: none` transitions instantaneously and ignore `@starting-style` exit or entry frames.
- **Correct Behavior (Prevention Rule)**: Always pair `starting:` utilities on `display`-toggled elements with `transition-discrete` alongside `transition-all` or explicit `transition-[opacity,transform,display]`.

### `[PF-004]` Manual Transparent `color-mix()` & Verbose `[var(--...)]` Syntax (Occurrences: 1)

- **Trigger**: Reaching for `bg-[color-mix(in_oklch,var(--color-x)_20%,transparent)]` or `style:z-index="var(--z-modal)"` in templates.
- **Wrong Behavior (Root Cause)**: Duplicates what Tailwind v4 compiles natively, bloats markup readability, and bypasses utility consistency.
- **Correct Behavior (Prevention Rule)**: Use native `/opacity` modifiers (`bg-x/20`) whenever blending a theme color with `transparent`, and use v4 parentheses shorthand (`z-(--z-modal)`, `text-(--custom)`) for arbitrary CSS variables. Keep raw `color-mix()` only when blending two non-transparent colors.

### `[PF-005]` Importing React `clsx`/`cn()` Helpers Into Svelte 5 Components (Occurrences: 1)

- **Trigger**: Porting React/Radix component examples into a Svelte 5 codebase.
- **Wrong Behavior (Root Cause)**: Adds unnecessary `clsx`/`tailwind-merge` runtime dependencies and boilerplate wrappers when Svelte 5 natively compiles array and object `class` expressions.
- **Correct Behavior (Prevention Rule)**: Use Svelte 5 native `class={["base", active && "bg-primary", className]}` directly on HTML and Bits UI elements; keep `clsx`/`tailwind-merge` strictly for React/JSX projects that already depend on them.

### `[PF-006]` `@theme inline` Shadow Tokens With `var(--color-*)` Ignore `shadow-<color>` Overrides (Occurrences: 1)

- **Trigger**: Defining a `--shadow-*` or `--text-shadow-*` token in `@theme inline` whose color is a CSS variable (e.g. `var(--color-signature)`) and pairing it with `shadow-<color>` / `text-shadow-<color>` modifiers.
- **Wrong Behavior (Root Cause)**: Tailwind v4 only auto-injects `var(--tw-shadow-color, ...)` / `var(--tw-text-shadow-color, ...)` for literal color values (`oklch(...)`, `#...`, `rgb(...)`). A bare `var(--color-*)` compiles raw without the hook, so color overrides silently do nothing.
- **Correct Behavior (Prevention Rule)**: Explicitly wrap the fallback variable in Tailwind's color hook inside `@theme inline`: `var(--tw-shadow-color, var(--color-signature))` for box shadows and `var(--tw-text-shadow-color, var(--color-signature))` for text shadows.
