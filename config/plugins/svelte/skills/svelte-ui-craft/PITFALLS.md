# Svelte UI Craft Known Pitfalls

> **Tier 2 Empirical Scar Tissue**: Read this ledger before authoring or debugging Bits UI v1 overlays or View Transitions.

---

## Pitfalls

### `[PF-UI-001]` Missing `forceMount` on Bits UI Animated Overlays (Occurrences: 1)

- **Trigger**: Adding Svelte `transition:fade` or `transition:fly` directly onto `<Dialog.Content>` without `forceMount` and a `child` snippet.
- **Wrong Behavior**: Bits UI unmounts the node immediately on close, cutting off exit animations.
- **Correct Behavior**: Pass `forceMount` and gate the animated element inside `{#snippet child({ props, open })}{#if open}<div {...props} transition:fly={...}>...</div>{/if}{/snippet}`.

---

### `[PF-UI-002]` Legacy Bits UI v0 `asChild` / `builders` / `el` Props (Occurrences: 1)

- **Trigger**: Using `asChild`, `let:builder`, `builders={[builder]}`, or `bind:el` in Bits UI v1 (Svelte 5).
- **Wrong Behavior**: Removed in Bits UI v1; causes runtime/type errors.
- **Correct Behavior**: Use `{#snippet child({ props })}` with `{...props}` and `ref = $bindable(null)`.

---

### `[PF-UI-003]` Missing `flushSync` Inside `document.startViewTransition()` (Occurrences: 1)

- **Trigger**: Updating `$state` inside `document.startViewTransition(() => { activeLayout = next; })` without `flushSync`.
- **Wrong Behavior**: Svelte batches DOM updates asynchronously after the snapshot callback returns, causing the View Transition to cross-fade stale frames.
- **Correct Behavior**: Wrap the state update in `flushSync(() => { ... })` from `"svelte"`.

---

### `[PF-UI-004]` Mixing `view-transition-name` With Svelte `transition:` Directives (Occurrences: 1)

- **Trigger**: Placing `view-transition-name` on an element that also uses Svelte `transition:`, `in:`, or `out:`.
- **Wrong Behavior**: Competing CSS/JS animation timelines cause flicker, stuck opacity, or aborted transitions.
- **Correct Behavior**: Use either native View Transitions (`Limbo`/`Portal` + `flushSync`) or Svelte `transition:` directives, never both on the same node.
