# Perchance Platform & DSL Known Pitfalls

> **Tier 2 Empirical Scar Tissue**: Read this ledger before authoring `.pjs` lists, square blocks `[...]`, or `$meta.dynamic` functions.

---

## Failure Parables

### `[PF-001]` Raw HTML Inside Square Blocks (Occurrences: 2)

- **Trigger**: Putting raw HTML tags inside `[...]` blocks in the HTML panel (e.g., `[p = "<p>hi</p>"]`).
- **Wrong Behavior (Root Cause)**: `innerHTML` parses before square blocks evaluate, so raw `<` breaks the template DOM.
- **Correct Behavior (Prevention Rule)**: Build HTML markup in the lists panel or use `\u003c` Unicode escapes inside HTML-panel square blocks.

---

### `[PF-002]` Comma-Command `if/else` Engine Bug (Occurrences: 2)

- **Trigger**: Appending `if/else` after a comma in the same square block (`[a = 1, if (a) { "yes" }]`).
- **Wrong Behavior (Root Cause)**: The Perchance compiler fails to parse `if/else` after a comma-command in the same block.
- **Correct Behavior (Prevention Rule)**: Split into separate square blocks: `[a = 1][if (a) { "yes" }]`.

---

### `[PF-003]` Re-Randomizing `.selectOne` Selections (Occurrences: 3)

- **Trigger**: Storing `[f = fruit.selectOne]` and referencing `[f]` multiple times expecting a frozen value.
- **Wrong Behavior (Root Cause)**: `selectOne` keeps sub-expressions unevaluated, so `[f]` re-randomizes on each evaluation.
- **Correct Behavior (Prevention Rule)**: Always use `[f = fruit.evaluateItem]` to evaluate and freeze a selection.

---

### `[PF-004]` DOM `id` Shadowing Top-Level Lists (Occurrences: 2)

- **Trigger**: Giving an HTML element an `id` that matches a top-level `.pjs` list name (e.g., `<div id="character">`).
- **Wrong Behavior (Root Cause)**: Browser `window` globals for element IDs shadow list names in expressions, producing silent errors or `[object HTMLDivElement]`.
- **Correct Behavior (Prevention Rule)**: Prefix DOM IDs (e.g., `id="ui-character"`) so they never collide with `.pjs` list identifiers.

---

### `[PF-005]` `$meta.dynamic` Scope Leaks (Occurrences: 2)

- **Trigger**: Referencing `root`, `window`, `document`, or top-level lists inside `$meta.dynamic`.
- **Wrong Behavior (Root Cause)**: Dynamic metadata executes in an isolated server compartment with no DOM or generator globals.
- **Correct Behavior (Prevention Rule)**: Read only `inputs.urlParams` inside `$meta.dynamic` and inline all helper mappings.

---

### `[PF-006]` Literal `{import:...}` Inside `<script>` Comments or Strings (Occurrences: 1)

- **Trigger**: Writing `{import:...}` inside HTML comments, `<script>` comments, or JS string literals (including error messages bundled by Vite into `dist/index.html`).
- **Wrong Behavior (Root Cause)**: Perchance's template parser scans the entire HTML panel before JS execution and attempts to resolve literal `{import:...}` tokens even inside comments and strings.
- **Correct Behavior (Prevention Rule)**: Never write literal `{import:...}` (or `\u{...}`) in the HTML panel or bundled JS—phrase prose without braces (e.g., `Bind fetch_web to super-fetch-plugin`) or build braces dynamically at runtime.
