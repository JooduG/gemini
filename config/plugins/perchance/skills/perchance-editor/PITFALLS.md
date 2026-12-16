# Perchance Editor & Deployment Known Pitfalls

> **Tier 2 Empirical Scar Tissue**: Read this ledger before driving live Perchance sessions, running AST edits, or deploying single-file HTML bundles.

---

## Failure Parables

### `[PF-001]` Launching Browser for Reads (Occurrences: 3)

- **Trigger**: Calling `perchance_start` just to read or grep generator source code.
- **Wrong Behavior (Root Cause)**: Spawning headless Firefox and clearing Cloudflare for read-only inspection adds 5–15 seconds of latency and brittle browser state.
- **Correct Behavior (Prevention Rule)**: Always call `perchance_pull` and `perchance_analyze` (browser-free, ~1s, stored under `${PLUGIN_DATA}/mirrors/<name>`) before starting Playwright.

---

### `[PF-002]` Chromium Cloudflare Block (Occurrences: 2)

- **Trigger**: Passing `engine: "chromium"` when `*.perchance.org` challenges headless browsers.
- **Wrong Behavior (Root Cause)**: Headless Chromium fails Cloudflare turnstile/JS challenges and stalls session startup.
- **Correct Behavior (Prevention Rule)**: Keep the default `engine: "firefox"` or route through the active Weld Companion Bridge (`127.0.0.1:8765`).

---

### `[PF-003]` Collab Room vs. Public Save (Occurrences: 2)

- **Trigger**: Editing a generator via `#edit:collab=KEY`.
- **Wrong Behavior (Root Cause)**: Reporting a collab mutation as deployed to public users.
- **Correct Behavior (Prevention Rule)**: Collab writes update only the shared room (`saveState: "unsaved"`). Only the generator owner's save publishes to the public URL.

---

### `[PF-004]` Unbounded Regex in Browser (Occurrences: 2)

- **Trigger**: Running full-document regex replacements across a 40k-line editor pane in Playwright.
- **Wrong Behavior (Root Cause)**: Full-pane rewrites overload Yjs CRDT synchronization and risk partial drops.
- **Correct Behavior (Prevention Rule)**: Use surgical `changes: [{oldString, newString}]` hunks in `perchance_edit` with automatic Yjs settlement.

---

### `[PF-005]` Bundle Size > 4.00 MB Yjs Freeze (Occurrences: 2)

- **Trigger**: Deploying an uncompressed single-file HTML bundle exceeding `4.00 MB` (`MAX_BUNDLE_BYTES`).
- **Wrong Behavior (Root Cause)**: Large payloads freeze the Perchance Yjs editor tab and fail synchronization.
- **Correct Behavior (Prevention Rule)**: Enforce the hard `4.00 MB` ceiling before writing (`perchance_app_deploy_preflight` or `deployBundle()`); externalize large media to CDN (`upload-plugin`) if needed.

---

### `[PF-006]` Closing Session Before Yjs Settlement (Occurrences: 2)

- **Trigger**: Calling `perchance_stop` immediately after `perchance_edit` or `session.write()`.
- **Wrong Behavior (Root Cause)**: Closing the browser before Yjs flushes its CRDT delta drops the edit silently.
- **Correct Behavior (Prevention Rule)**: Keep `settle: true` (default) or verify `perchance_status` before closing the session.

---

### `[PF-007]` Collab Key Leak Outside `.env` (Occurrences: 1)

- **Trigger**: Passing `#edit:collab=KEY` or `PERCHANCE_KEY` in committed scripts, docs, or memory logs.
- **Wrong Behavior (Root Cause)**: Anyone with the collab key can edit the shared room.
- **Correct Behavior (Prevention Rule)**: Read `PERCHANCE_URL` and `PERCHANCE_KEY` exclusively from local `.env` (gitignored).

---

### `[PF-008]` MCP App UI Leaks Agent Jargon or Plugin-Relative Paths (Occurrences: 2)

- **Trigger**: Surfacing raw MCP tool error strings or multi-tab jargon in the Studio UI, accepting unnormalized Perchance URLs, or resolving relative file paths (`dist/index.html`) inside the plugin MCP server.
- **Wrong Behavior (Root Cause)**: Humans see confusing tool names (`Run perchance_pull first`), full URLs fail mirror lookup, and relative paths resolve inside `~/.gemini/config/plugins/perchance-plugin/` instead of the user's workspace.
- **Correct Behavior (Prevention Rule)**: Keep Studio as a single-screen, tab-free workspace with plain-English `userMessage` strings and collapsible drawers for secondary tools (`Deploy Bundle`, `Live Browser Logs`); normalize full `perchance.org/<slug>` URLs on both server and UI; and pass/prompt for absolute workspace paths in Deploy.

---

### `[PF-009]` Synchronous `session.pull()` & `PerchanceSession` Shape Mismatches (Occurrences: 1)

- **Trigger**: Calling `session.pull(...).catch(...)`, reading `session.generatorName` / `status().open`, or expecting `{ text }` objects from `session.read()`.
- **Wrong Behavior (Root Cause)**: Throws `session.pull(...).catch is not a function`, returns `undefined` generator names, or drops lines.
- **Correct Behavior (Prevention Rule)**: Wrap `session.pull()` in `try { await Promise.resolve(...); } catch`, read `session.generator` and `status().running`, and strip `/^\d+\|/` from `session.read()` strings.

---

### `[PF-010]` Backgrounded Chrome Tab & Large-Bundle Bridge Timeouts (Occurrences: 1)

- **Trigger**: Running `findings`, `outline`, `html_map`, or `perchance_deploy` over Companion Bridge on a backgrounded Chrome tab or a `> 1 MB` minified Vite bundle.
- **Wrong Behavior (Root Cause)**: Bridge calls time out after 15–30s (`Bridge call timed out`).
- **Correct Behavior (Prevention Rule)**: Focus the target Perchance tab in Chrome before bridge calls, or pass `forcePlaywright: true` to `perchance_deploy` for unattended deploys.
