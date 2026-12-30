---
name: svelte-ui-craft
description: >-
  `bits-ui ^2.20.6` headless primitives, accessible overlays (Dialog, Select, Popover,
  Tooltip), and Limbo-Portal View Transitions in Svelte 5. Use when building or
  debugging `bits-ui ^2.20.6` components, `child` snippets, `forceMount` transitions,
  or persistent DOM View Transitions. Do NOT use for core Svelte 5 runes/state
  (use `svelte-runes`), post-correction issue filing (use `svelte-feedback`),
  standalone Tailwind CSS tokens (use `tailwind`), or generic HTML/CSS APIs
  (use `modern-web-guidance`). When a workspace defines a local `motion` skill,
  defer all transition choreography, reduced-motion rules, and View Transition
  wrappers to it.
---

# Svelte 5 UI Craft (`bits-ui ^2.20.6` & View Transitions)

## 1. Mandatory Pre-Flight & Pitfalls

- **Read Scar Tissue First**: Inspect [PITFALLS.md](./PITFALLS.md) before authoring or debugging `bits-ui ^2.20.6` overlays or View Transitions (`[PF-UI-001]`–`[PF-UI-004]`).
- **Opt-In Scope**: Only apply Bits UI patterns in repositories where `bits-ui` is installed (or explicitly requested).

## 2. Core Invariants

### `bits-ui ^2.20.6` (`child` Snippets, `forceMount` & Overlay Parity)

- **No `asChild` / `builders` / `el`**: Render delegation uses `{#snippet child({ props })}` and element refs use `ref = $bindable(null)`.
- **Transitions Require `forceMount`**: Set `forceMount` on `Overlay`/`Content` and wrap inner markup in `{#if open}` with Svelte `transition:` / `in:` / `out:` directives.
- **Declarative Dismissal**: Use `escapeKeydownBehavior` and `interactOutsideBehavior` props instead of cancelling DOM events.
- **Discriminant `type`**: `Select.Root`, `Combobox.Root`, and `Slider.Root` require `type="single"` or `type="multiple"`.
- **`wrapperProps` Inline `style` Precedence**: When spreading `{...wrapperProps}` on portaled `Tooltip.Content` or `Select.Content`, apply `style:z-index` (or Tailwind `!`) instead of a bare `z-*` class that loses to injected inline `style`.
- **Backdrop Drag-Dismiss Guard**: On informational modals with outside-click dismissal, verify both `pointerdown` and `pointerup` occur outside the panel (preventing text-selection drags out of inputs from closing the modal). Disable outside-click dismissal on dirty forms and destructive confirms (`interactOutsideBehavior="ignore"`).
- **Context Menu Keyboard Parity**: Any custom `contextmenu` trigger must also open on `Shift+F10` anchored to the element and pair with a visible `⋯` button.

### Limbo-Portal View Transitions

- **Preserve Live DOM**: Keep persistent nodes mounted inside a hidden `Limbo` container (`display: none`) and reparent via `appendChild` into `Portal` slots instead of unmounting.
- **Synchronous Flush**: Wrap state mutations inside `document.startViewTransition(() => flushSync(() => { ... }))`—unless a repo-local `motion` skill defines a project wrapper (e.g., `guarded_transition()`), in which case defer to that wrapper.
- **Never Mix Transition Systems**: Never combine `view-transition-name` with Svelte `transition:` / `in:` / `out:` directives on the same element.

## 3. Reference & Template Map (1-Hop)

- **Empirical Scar Tissue**: [PITFALLS.md](./PITFALLS.md) — read before editing Bits UI or View Transition components.
- **Bits UI (`^2.20.6`) Manual**: [references/bits-ui-v1.md](./references/bits-ui-v1.md) — open for primitive directory, `WithoutChildrenOrChild<T>`, `mergeProps`, `wrapperProps` stacking, `Select.Trigger` typeahead focus handoff, and nested dialog CSS vars.
- **Limbo-Portal View Transitions**: [references/limbo-portal-transitions.md](./references/limbo-portal-transitions.md) — open for `flushSync` and rigid-body `::view-transition-*` CSS rules.
- **UI Templates**: [assets/templates/BitsDialog.svelte](./assets/templates/BitsDialog.svelte), [assets/templates/BitsSelect.svelte](./assets/templates/BitsSelect.svelte), [assets/templates/Limbo.svelte](./assets/templates/Limbo.svelte), [assets/templates/Portal.svelte](./assets/templates/Portal.svelte), [assets/templates/portal-registry.svelte.ts](./assets/templates/portal-registry.svelte.ts).
