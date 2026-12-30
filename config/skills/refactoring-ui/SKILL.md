---
name: refactoring-ui
description: Tactical visual-design craft, layout hierarchy, spacing scales, typography legibility, palette math, and component refactoring from Refactoring UI. Use when designing, styling, or refactoring standalone web apps or prototypes that lack a project-specific design system, or when asked for general UI hierarchy and visual polish advice. Do NOT use when a workspace has an authoritative DESIGN.md or local design skill (defer to local design), or for backend logic, non-UI copywriting, database schemas, or raw SVG illustration authoring.
---

# Refactoring UI

Design, build, and refactor web and application interfaces using constrained token systems, deliberate visual hierarchy, perceptual color math, and deterministic accessibility auditing.

> [!IMPORTANT]
> Existing project tokens and color spaces always win. When working inside a codebase with Tailwind v4 OKLCH tokens or a `DESIGN.md`, apply the structural craft heuristics here while snapping values to the repository's existing tokens rather than injecting `assets/tokens.css`.

## Operating Modes

Select the workflow matching the user's request before editing code.

### Build Mode (New Page, Component, or Feature)

1. Start with one core functional feature, never the outer navigation shell.
2. Establish structural hierarchy in grayscale first using spacing, weight, and contrast before introducing brand color.
3. Commit to a single design personality across four levers: typeface family, base hue family, corner radius (`0px` formal, `2–6px` neutral, `8–16px` playful — never mix square and large rounded), and microcopy register.
4. Adopt the repository's token system (or bootstrap from `assets/tokens.css` / `assets/tokens.json` on greenfield light-mode projects) before writing component styles.
5. Ship the smallest useful version first; omit unbuilt "nice-to-have" chrome and prioritize the empty state for user-generated views.

### Refactor / Audit Mode (Cluttered, Flat, Inconsistent, or Inaccessible UI)

1. Run `python scripts/audit-ui-tokens.py lint-css <file>` on standalone CSS/SCSS stylesheets to surface mechanical anti-patterns immediately.
2. Audit visual hierarchy first: identify the single primary element or action, then de-emphasize competing secondary and tertiary elements via softer color, lower weight, or removed background fills.
3. Replace arbitrary pixel values with constrained spacing and type scales, eliminate redundant labels and excess borders, and verify WCAG 2.1 contrast ratios programmatically.
4. Present concrete code diffs paired with concise rationale referencing the specific failure mode fixed.

## Progressive Disclosure Routing (1-Hop)

Read only the reference files required for the active task; never load all references up front:

| Task Condition | Read File |
| :--- | :--- |
| New feature kickoff, personality selection, hierarchy triage, labels, button/destructive action priority, icon or border weight balance | [references/workflow-and-hierarchy.md](./references/workflow-and-hierarchy.md) |
| Page width, fixed vs. fluid grid decisions, mobile-first sizing, form columns, proximity grouping, responsive scaling | [references/layout-and-spacing.md](./references/layout-and-spacing.md) |
| Font selection, hand-crafted type scale, line length, baseline alignment, proportional line-height, links, table numbers, letter-spacing | [references/typography.md](./references/typography.md) |
| Building 9-shade palettes, saturation decay, HSP hue rotation, cool/warm greys, WCAG contrast flipping or dark-panel text | [references/color-and-accessibility.md](./references/color-and-accessibility.md) |
| Raised/inset light physics, 5-level two-part shadows, hero photo overlays, icon/screenshot sizing, user-uploaded avatars, empty states, border removal | [references/depth-images-and-polish.md](./references/depth-images-and-polish.md) |
| Concrete Before -> After transformations for cards, data tables, settings forms, colored alerts, destructive modals, or empty states | [references/component-refactoring-patterns.md](./references/component-refactoring-patterns.md) |
| Motion 5-lane partition, 4-tier veto cascade, reduced-motion 3-layer model, interaction contracts, streaming a11y, and Undo safety | [references/motion-and-interaction.md](./references/motion-and-interaction.md) |
| Platform scar tissue (View Transitions, OKLCH, Tailwind v4, void `<input>`, iOS `100dvh`, `content-visibility`, `html` `font-size`) | [PITFALLS.md](./PITFALLS.md) |
| Bootstrapping greenfield light-mode CSS custom properties or JS token configs | [assets/tokens.css](./assets/tokens.css) or [assets/tokens.json](./assets/tokens.json) |

## Core Craft Guardrails

Enforce these rules unless the user's existing design system explicitly mandates otherwise:

1. **Hierarchy via 3 levers, never size alone**: Use at most two UI font weights (`400`/`500` regular, `600`/`700` bold; never `<400` in UI controls) and clear contrast tiers. Emphasize primary elements by de-emphasizing competing siblings.
2. **Color space & contrast**: Prefer **OKLCH** in modern CSS/Tailwind v4 projects (perceptually uniform lightness natively) and **HSL** where OKLCH is unavailable. Avoid pure `#000000` solid surfaces, enforce `>=4.5:1` for normal text and `>=3.0:1` for large text and UI components, cap gradient hue spread at `<=30°`, avoid muddy grey or washed-out low-opacity white text on saturated colored panels, and never communicate state via color alone.
3. **Constrained scales only**: Use non-linear spacing steps (`>=25%` apart; `4, 8, 12, 16, 24, 32, 48, 64, 96...`) and discrete type stops in `rem` or `px` (avoid `em` for `font-size` except intentional proportional inline `<code>`).
4. **Unambiguous proximity**: Outer spacing between unrelated groups must strictly exceed inner spacing inside each group.
5. **Typography legibility locks**: Constrain body paragraphs to `45–75ch`, align mixed inline sizes by `baseline`, left-align blocks longer than `2–3` lines, right-align numeric table columns with `tabular-nums`, pair `text-align: justify` with `hyphens: auto`, and add positive `letter-spacing` (`0.05em–0.1em`) on `text-transform: uppercase`.
6. **Hierarchy-first actions**: Reserve bold solid fills for the single primary action. Style non-primary destructive actions as secondary or tertiary at rest; apply solid danger red only inside the confirmation dialog where deletion is primary, use explicit verb-noun labels (`Delete item` / `Keep item`, never Yes/No/OK), and always place initial keyboard focus on the non-destructive Cancel/Keep action.
7. **Media, icons & empty states**: Keep `16–24px` icons near native size inside tinted containers rather than scaling `3–4x`, add a subtle inset hairline overlay on user-uploaded media to prevent edge bleed, and hide inert filters/tabs in empty states.
8. **Avoid generic clichés**: Skip redundant `Label: Value` stacks when format speaks for itself, identical bordered SaaS cards, gratuitous ALL-CAPS eyebrows above every heading, and trailing arrows on every button.

## Deterministic Verification Loop

For standalone CSS/HSL/hex/RGB projects, run `scripts/audit-ui-tokens.py` (Python 3.10+, zero external dependencies; JSON on `stdout`, exit `0` pass / `1` failure / `2` usage error — note: `parse_color()` accepts `#hex`, `rgb/rgba`, and `hsl/hsla`, not `oklch()`):

```bash
python scripts/audit-ui-tokens.py lint-css path/to/styles.css --strict
python scripts/audit-ui-tokens.py contrast --fg "hsl(183, 70%, 84%)" --bg "hsl(183, 76%, 24%)" --level normal
python scripts/audit-ui-tokens.py hsp --color "hsl(50, 96%, 55%)"
python scripts/audit-ui-tokens.py check-scale --values "4,8,12,16,24,32,48,64,96"
python scripts/audit-ui-tokens.py generate-palette --base "hsl(211, 80%, 48%)" --name primary
```
