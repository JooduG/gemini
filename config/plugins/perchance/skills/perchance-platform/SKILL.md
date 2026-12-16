---
name: perchance-platform
description: "Authoritative technical specification for the Perchance Platform Engine, DSL compilation semantics (`.selectOne` vs `.evaluateItem`), lifecycle execution order, dynamic metadata sandbox (`$meta.dynamic`), iframe runtime constraints / Permissions-Policy, engine gotchas, and official auxiliary plugins (`comments-plugin`, `secret-plugin`, `super-fetch-plugin`, `music-generation`). Use when authoring or debugging `.pjs` lists, Perchance HTML templates, or iframe-hosted capabilities. Do NOT use for `ai-text-plugin` (use `perchance-plugin-text`), `text-to-image-plugin` (use `perchance-plugin-image`), or `server-plugin` (use `perchance-server-plugin`)."
---

# Perchance Platform & DSL Specification

> Read [PITFALLS.md](./PITFALLS.md) before authoring `.pjs` lists, square blocks `[...]`, or `$meta.dynamic` functions.
> For live `*.perchance.org` iframe Permissions-Policy, WebGPU/OPFS/SAB limits, SOP worker rules, and dev-hook patterns, see [references/iframe-constraints.md](./references/iframe-constraints.md).

Authoritative reference for Perchance platform semantics, compilation invariants, execution order, `$meta.dynamic`, and auxiliary plugins.

---

## 2.0 Engine Execution Model

Execution proceeds strictly in three distinct phases:

1. **HTML Parsing**: HTML panel structure is inserted without executing `<script>` tags.
2. **Script Execution**: All `<script>` and `<script type="module">` tags run top-to-bottom.
3. **Square Block Evaluation**: All square blocks `[...]` across the lists and HTML panels execute top-to-bottom and left-to-right **only after all scripts have completed**.

### Dynamic Updates

- `update()`: Re-evaluates all square blocks in the DOM (does not reload the page or reset JavaScript variables).
- `update(elementId)`: Scopes re-evaluation strictly to children of the specified container element.

---

## 3.0 DSL Compilation & Selection Semantics

### Odds (`^`)

- Static odds: `item ^2`, fractional `item ^0.3`.
- Dynamic odds: `item ^[expr]` re-evaluated on every selection (e.g. `item ^[level > 5]`).

### Alternation & Interpolation

- Inline choices: `{sword|bow|staff}`. Weighted: `{sword^3|bow}`.
- Silent assignment: `[x = 5, ""]` (runs expression, returns empty string).
- Dynamic-variable shorthand: `init = [a=1, b=2]` re-runs every time `init` is referenced.

---

## 4.0 Dynamic Metadata (`$meta.dynamic`)

Use `$meta.dynamic` when social share cards or page titles depend on URL parameters:

```pjs
$meta
  title = Character Library
  description = Default fallback description.

  async dynamic(inputs) =>
    const id = inputs.urlParams.character;
    if (!id || !/^[a-z0-9-]{1,60}$/i.test(id)) return {};

    const res = await fetch(`https://example.com/api/characters/${encodeURIComponent(id)}`);
    if (!res.ok) return {};
    const char = await res.json();

    return {
      title: `${char.name} — RPGlitch`,
      description: char.summary,
      image: char.avatarUrl
    };
```

- **Sandbox Constraints**: Self-contained JavaScript only. No DOM, `window`, `document`, or top-level lists. Execution has a **4-second hard timeout**.

---

## 5.0 Auxiliary Official Plugins Directory

### 5.1 `comments-plugin` (Chat & Discussion)

```pjs
comments = {import:comments-plugin}
```

Embeds a realtime discussion stream:

```javascript
outputEl.innerHTML = root.comments({
  channel: "general-chat",
  forceColorScheme: "dark",
  adminPasswordHash: "sha256-hash-here",
});
```

### 5.2 `secret-plugin` (Post-Quantum Public-Key Encryption)

```pjs
secret = {import:secret-plugin}
```

FIPS 203 ML-KEM post-quantum asymmetric encryption:

```javascript
const keys = root.secret.generateKeyPair(); // { public, private }
const cipher = root.secret.encrypt("Secret message", keys.public);
const plain = root.secret.decrypt(cipher, keys.private);
```

### 5.3 `super-fetch-plugin` (CORS Proxy)

```pjs
superFetch = {import:super-fetch-plugin}
```

Bypasses CORS restrictions in generator runtime code via an official proxy:

```javascript
const data = await root
  .superFetch("https://api.external.com/data")
  .then((r) => r.json());
```

### 5.4 `music-generation` (Soundtrack Composition)

Composes structured instrumental/vocal MP3 tracks via the Perchance audio engine.

- Always require user gesture before initiating playback (`new Audio(url).play()`).
- Implement volume crossfading for seamless atmosphere transitions.
