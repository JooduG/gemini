# Tailwind CSS v4 Reference Patterns

Framework-agnostic CSS and HTML patterns for Tailwind CSS v4.2+. Adapt class binding syntax to the host framework (Svelte 5 native `class={[...]}`; React/JSX `className`).

## 1. CSS-First `@theme` Starter & Theme Modifiers

```css
@import "tailwindcss";

@theme {
  --color-surface: oklch(0.205 0 none);
  --color-ink: oklch(0.85 0.02 245);
  --color-accent: oklch(0.67 0.16 258);

  --radius-sm: 0.25rem;
  --radius-md: 0.5rem;
  --radius-lg: 1rem;

  --animate-fade-in: fade-in 0.2s ease-out;
  --animate-shimmer-sweep: shimmer-sweep 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;

  @keyframes fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes shimmer-sweep {
    0% { background-position: 100% 0; }
    100% { background-position: -150% 0; }
  }
}

/* Reference external CSS variables directly */
@theme inline {
  --font-sans: var(--font-inter), system-ui, sans-serif;
}

/* Force variables to emit even when unused */
@theme static {
  --color-brand: oklch(0.65 0.15 240);
}

/* Lock down a default scale by resetting its namespace */
@theme {
  --tracking-*: initial;
  --leading-*: initial;
}
```

## 2. Custom Variants (`@custom-variant`)

Use `@custom-variant` for class-based dark mode or concise shorthands for headless UI libraries (Bits UI, Radix, Ark UI):

```css
/* Class-based dark mode */
@custom-variant dark (&:where(.dark, .dark *));

/* Optional headless UI state shorthands */
@custom-variant state-open (&[data-state="open"]);
@custom-variant state-closed (&[data-state="closed"]);
```

Without custom variants, v4 supports bare attribute existence and bracketed values directly in HTML:

```html
<button data-active class="border border-ink/20 data-active:border-accent data-[state=open]:bg-accent/15">
  Toggle
</button>
```

## 3. Custom Utilities (`@utility`)

Write standard CSS declarations inside `@utility` so they integrate cleanly with Tailwind variants (`hover:`, `md:`, `pointer-coarse:`):

```css
@utility scrollbar-none {
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

@utility touch-target-coarse {
  @media (pointer: coarse) {
    min-width: 44px;
    min-height: 44px;
  }
}
```

## 4. Native Popover / Dialog Entry & Exit Transitions (`starting:` + `transition-discrete`)

```html
<button popovertarget="info-popover">Open</button>
<div
  id="info-popover"
  popover
  class="opacity-0 scale-95 transition-all transition-discrete duration-200 ease-out open:opacity-100 open:scale-100 starting:open:opacity-0 starting:open:scale-95 motion-reduce:transition-none"
>
  Popover content
</div>
```

## 5. Built-In Container Queries & Pointer Variants

```html
<div class="@container">
  <div class="flex flex-col gap-2 @md:flex-row @max-sm:gap-1 @min-[475px]:items-center">
    <button class="p-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:p-3">
      Action
    </button>
  </div>
</div>
```

## 6. Scoped `<style>` Reference Directive (Svelte / Vue / CSS Modules)

When a component genuinely requires a scoped `<style>` block and wants access to theme utilities or `@variant`:

```css
<style>
  @reference "../media/design.css";

  .special-surface {
    @variant pointer-coarse {
      padding: 0.75rem;
    }
  }
</style>
```

## 7. v3-to-v4 Migration Checklist

* Replace `tailwind.config.js`/`.ts` with `@theme` in CSS.
* Replace `@tailwind base; @tailwind components; @tailwind utilities;` with `@import "tailwindcss";`.
* Replace `darkMode: "class"` with `@custom-variant dark (&:where(.dark, .dark *));`.
* Replace `bg-[--var]` / `bg-[var(--var)]` with `bg-(--var)` parentheses shorthand.
* Replace `require("tailwindcss-animate")` with `@theme` `--animate-*` + `@keyframes` and `starting:` + `transition-discrete`.
* Replace `@tailwindcss/container-queries` plugin with built-in `@container` and `@sm:`/`@max-*:` variants.
* Replace custom JS plugins with CSS `@utility` and `@custom-variant`.
