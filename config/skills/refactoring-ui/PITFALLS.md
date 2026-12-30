# UI, Tailwind v4, OKLCH & Motion Pitfalls

> Platform truths distilled from production web apps. Read before authoring CSS tokens, View Transitions, or interactive overlays.

---

## Pitfall 1: Mixing `view-transition-name` with Framework Transition Directives (Occurrences: 1)

- **Trigger**: Swapping views, cards, or backdrops while `document.startViewTransition()` runs.
- **Wrong Behavior**: Keeping `view-transition-name` bound alongside Svelte `transition:` / `in:` / `out:` directives (or CSS exit fades) on the same DOM node captures overlapping snapshots and leaves frozen double ghosts.
- **Correct Behavior**: Clear `view-transition-name` when running clone/directive transitions, and let either the View Transition or the framework directive own the node — never both.

## Pitfall 2: Raw `document.startViewTransition()` Concurrency & Missing Reduced-Motion (Occurrences: 1)

- **Trigger**: Triggering view/layout morphs via raw `document.startViewTransition()`.
- **Wrong Behavior**: Skipping a single-flight concurrency guard, unsupported-browser fallback, or explicit `prefers-reduced-motion: reduce` CSS rule (`::view-transition-*` does **not** automatically honor reduced motion). Duplicate `view-transition-name` values anywhere in the document cancel the transition.
- **Correct Behavior**: Wrap transitions in a single-flight guarded helper that falls back synchronously when unsupported, flushes DOM updates inside the callback, and collapses `::view-transition-*` durations to `0.01ms` under `prefers-reduced-motion: reduce`.

## Pitfall 3: Stray Space in `:root.<class>::view-transition-*` Selectors (Occurrences: 1)

- **Trigger**: Scoping `::view-transition-group`, `::view-transition-old`, or `::view-transition-new` to a root state class.
- **Wrong Behavior**: Writing `:root.is-swapping ::view-transition-old(...)` parses as a descendant combinator and never matches.
- **Correct Behavior**: Attach the pseudo-element directly with no space: `:root.is-swapping::view-transition-old(...)`.

## Pitfall 4: OKLCH Neutral `h = 0` Hue Drift & `@theme inline` Dynamic Variables (Occurrences: 2)

- **Trigger**: Defining achromatic `oklch()` neutrals or composite Tailwind v4 `@theme` tokens referencing a dynamic CSS custom property.
- **Wrong Behavior**: Writing `oklch(0.205 0 0)` pulls `color-mix(in oklch, ...)` toward `0°` mauve/red. Putting a composite token referencing a dynamic variable (e.g., `var(--color-accent)`) in regular `@theme` freezes its value at `:root` instead of inheriting per-component overrides.
- **Correct Behavior**: Use `none` hue for achromatic neutrals (`oklch(0.205 0 none)`) or mix in Cartesian `oklab`, and place composite tokens that depend on local variable overrides inside `@theme inline`.

## Pitfall 5: Tailwind v4 `scale-*` vs. `transition-[transform]` (Occurrences: 1)

- **Trigger**: Animating hover scale with Tailwind v4 `scale-*` utilities.
- **Wrong Behavior**: Pairing `hover:scale-*` with `transition-[transform]` snaps instantly because Tailwind v4 `scale-*` writes the individual CSS `scale` property rather than `transform`.
- **Correct Behavior**: Pair Tailwind v4 `scale-*` utilities with `transition-[scale]`, and keep bare values (no `blur()`/`brightness()` wrapper) for `--blur-*` and `--brightness-*` tokens so native utilities generate cleanly.

## Pitfall 6: Missing `color-scheme: dark` Auto-Inverting Small Icons (Occurrences: 1)

- **Trigger**: Rendering small dark-background thumbnails or icons in natively dark UIs.
- **Wrong Behavior**: Omitting `<meta name="color-scheme" content="dark" />` and `color-scheme: dark;` on `html, body` lets Chromium's Auto Dark Mode classifier invert small low-color-count images.
- **Correct Behavior**: Declare `color-scheme: dark` in both HTML `<meta>` and base CSS on dark-mode apps.

## Pitfall 7: `::before` Border Utilities on Void `<input>` Elements (Occurrences: 1)

- **Trigger**: Applying a utility class that draws borders/glows via `::before` directly onto `<input>` or `<select>`.
- **Wrong Behavior**: Void/replaced elements do not render `::before` pseudo-elements, so borders and focus glows silently disappear.
- **Correct Behavior**: Wrap the `<input>` in a non-void container (`<div>`/`<span>`) carrying the `::before` utility and keep the inner input transparent and borderless.

## Pitfall 8: `:focus-within` Card Trap (Occurrences: 1)

- **Trigger**: Revealing hover overlays or HUDs on cards that restore focus after modal/menu close.
- **Wrong Behavior**: Raw `:focus-within` locks mouse-clicked and focus-restored cards into their hover/HUD state.
- **Correct Behavior**: Use `:focus-visible` / `:has(:focus-visible)` and guard `focusin` handlers with `matches(":focus-visible")`.

## Pitfall 9: iOS Virtual Keyboard `100dvh` Trap (Occurrences: 1)

- **Trigger**: Bottom-docked composers or sticky footers on mobile Safari.
- **Wrong Behavior**: Relying on `100dvh` alone leaves the composer obscured by the iOS virtual keyboard.
- **Correct Behavior**: Pair `interactive-widget=resizes-content` with a `requestAnimationFrame`-throttled `window.visualViewport` (`resize` + `scroll`) inset calculation (`layoutHeight - visualViewport.height - visualViewport.offsetTop`).

## Pitfall 10: `content-visibility: auto` vs. `innerText` (Occurrences: 1)

- **Trigger**: Asserting or reading full text from a virtualized feed using `content-visibility: auto`.
- **Wrong Behavior**: `innerText` silently omits off-screen virtualized rows.
- **Correct Behavior**: Use `textContent` when reading or asserting full container content.

## Pitfall 11: Scaling `html` `font-size` Above `1rem` Inflates Layout Spacing (Occurrences: 1)

- **Trigger**: Raising base body copy size (e.g., to `18px` / `1.125rem`).
- **Wrong Behavior**: Applying the larger font size to `html, body` together redefines `1rem` and inflates every `rem`-based spacing, padding, and layout token.
- **Correct Behavior**: Keep `html` at `1rem` (`16px`) and apply the larger body font size on `body` only.
