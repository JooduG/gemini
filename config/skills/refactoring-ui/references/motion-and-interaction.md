# Motion & Structural Interaction Governance

Distilled motion choreography, reduced-motion enforcement, and interaction accessibility rules.

## 1. 4-Tier Veto Cascade

Resolve design/motion conflicts strictly in this order:

1. **Parity & Access wins**: `prefers-reduced-motion`, keyboard access, abort controls, and data safety veto everything else.
2. **Reading Calm wins**: Sustained reading and live streaming text get `>= 4.5:1` contrast, `50–75ch` measure, zero per-word fade/blurIn, and zero vertical `translateY` on prose.
3. **Productive Speed wins**: Tool/settings screens stay fast (`<= 300ms`, `0ms` on high-frequency keyboard repeats, zero overshoot).
4. **Expressive Feel**: Reserved for rare hero/stage moments after tiers 1–3 pass.

## 2. 5-Lane Animation Partition

Every UI motion belongs to **one** lane:

| Lane | Domain | Technology | Invariant |
| :--- | :--- | :--- | :--- |
| **Lane 1** | Persistent In-Place State | CSS transitions, Grid `grid-rows-[0fr]/[1fr]` | Never use effect/`rAF`/`setTimeout` to toggle transition classes. |
| **Lane 2** | Tactile Micro-Impulses | WAAPI / Spring actions | Suppress CSS `transform` transitions while active. |
| **Lane 3** | Conditional Mount Surfaces | Framework `in:`/`out:`/`transition:` directives | Never build paired boolean + `rAF` + `setTimeout` mount state machines. |
| **Lane 4** | Spatial Transfers | Guarded View Transitions OR clone flights | Trigger View Transitions from parent routers/controllers only. |
| **Lane 5** | Inter-Surface Handoffs | Snap-close or stationary stacking | Never animate two blurred backdrops simultaneously on the same tick. |

## 3. 3-Layer Reduced-Motion Model

1. **CSS layer**: Collapse `animation-duration` and `::view-transition-*` to `0.01ms` inside `@media (prefers-reduced-motion: reduce)`.
2. **Runtime layer**: Sync an `is_reduced` flag to `matchMedia("(prefers-reduced-motion: reduce)")` and collapse JS/WAAPI transitions to `0ms`.
3. **Caller layer**: Gate manual clone flights and continuous custom CSS `transition-*` elements explicitly.

## 4. Core Timing & Easing Rules

- **Press vs. Commit Split (WCAG 2.5.2)**: `pointerdown` / `:active` owns visual press (`<= 150ms`); `pointerup` / `click` commits the action so sliding off cancels cleanly.
- **Hover Menu Dwell**: Use `300–500ms` enter dwell and `500ms` exit grace on cascading hover menus.
- **No Animated `backdrop-filter: blur()`**: Fade blurred layers by `opacity` alone.
- **No Layout-Property Transitions or `transition-all`**: Animate `transform`, `scale`, and `opacity` instead of `width`/`height`/`top`/`left`/`margin`/`padding`; start floating overlays at `scale(0.95)`, never `scale(0)`.
- **Asymmetric Exits**: Prefer faster exit durations with `ease-out` / drawer curves over `ease-in` on UI controls.
- **Streaming Auto-Scroll**: Detach stick-to-bottom immediately on upward user scroll; re-engage only on manual return to bottom or explicit Jump action.

## 5. Structural Interaction & Safety Contracts

- **Semantic Honesty**: `<a href>` navigates; `<button type="button">` mutates in place; `cursor: pointer` on enabled controls, `not-allowed` on disabled.
- **Target & Font Floors**: `>= 24×24px` (WCAG 2.5.8 AA), `>= 44×44px` on coarse pointers with `>= 8px` gap; keep UI text and form controls `>= 1rem` (`16px`) and never use `maximum-scale=1`.
- **Hover Parity**: Hover emphasizes, never gates (`@media (hover: hover)` for custom `:hover`; visible at rest on `hover: none`).
- **Select Thresholds**: `< 5` options -> segmented control/radios/toggle; `5–12` -> Select; `> 12` -> searchable Dropdown. Toggles take immediate effect (no Save button).
- **Blast-Radius Safety & Undo**:
  - Irreversible/high-blast-radius deletes: confirm-only `role="alertdialog"`, explicit verb-noun labels (`Delete item` / `Keep item`), initial focus on Cancel/Keep, disabled backdrop/Enter confirm, no hold-to-confirm (WCAG 2.5.7).
  - Routine reversible deletes: execute immediately with inline Undo or a **non-auto-dismissing** Undo toast (never auto-dismiss sole Undo in 3–5s — WCAG 2.2.1).
- **Streaming Accessibility**: Use `role="log"` on history, silent `aria-busy="true"` during streaming (never `aria-live` on the token-receiving node), one pre-mounted sr-only `role="status" aria-live="polite"` announcer for completion, and never steal focus from the composer.
