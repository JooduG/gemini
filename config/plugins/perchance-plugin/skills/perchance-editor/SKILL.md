---
name: perchance-editor
description: >-
  Operating manual for the Perchance MCP server (18 model tools), Perchance Studio
  MCP App, Companion Bridge sidecar, AST static analyzer, and single-file bundle
  deployment (`<= 4.00 MB`). Use when pulling, reading, editing, AST-linting
  (`perchance_analyze`), live-testing, or deploying a Perchance.org generator
  (`perchance_deploy`, `npm run deploy:auto`). Do NOT use for Perchance DSL
  grammar rules (use `perchance-platform`), AI text generation (use
  `perchance-plugin-text`), or image generation (use `perchance-plugin-image`).
---

# Perchance Editor, Studio & Deployment

> Read [PITFALLS.md](./PITFALLS.md) before driving live sessions or deploying bundles. For full 5-stage release checklists, see [references/release-protocol.md](./references/release-protocol.md).

Reads and AST analysis are browser-free: `perchance_pull` caches `main.pjs` and `index.html` under `${PLUGIN_DATA}/mirrors/<name>` in ~1s. Use `perchance_start` (Playwright) or the Companion Bridge (`127.0.0.1:8765`) for live edits, UI testing, and bundle deployment.

## Consolidated Tool Map (18 Model Tools)

| Category | Tools | Capabilities |
| :--- | :--- | :--- |
| **Studio UI** | `perchance_studio` | Single-screen, tab-free Generator Workspace (`aux_pane` + `global` sidebar) with live tab/mirror chips, Code Check, live Weld actions, and collapsible Deploy/Logs drawers. |
| **Session & Status** | `perchance_start`, `perchance_status`, `perchance_stop` | Firefox Playwright session (Cloudflare clearance); unified Playwright + Companion Bridge + mirror status. |
| **Code & Mirrors** | `perchance_pull`, `perchance_read`, `perchance_edit` | Browser-free mirror fetch; numbered line/regex reads; surgical `changes` hunks or full-pane writes with Yjs settle. |
| **Virtual Store** | `perchance_files` | `src/` management (`action: "list" \| "read" \| "write" \| "delete"`). |
| **Testing & UI** | `perchance_refresh`, `perchance_snapshot`, `perchance_interact`, `perchance_evaluate` | Preview reload, interactive element snapshot, click/type/wait/press/screenshot, JS eval. |
| **Perchance AI Helper** | `perchance_ai` | Send prompts to Perchance's built-in `#aiAgentPanelEl` sidebar in `#edit`, read replies/tool steps, check status, or stop (`send`, `read`, `status`, `stop`). |
| **Diagnostics** | `perchance_logs` | Syntax errors, runtime page errors, and console tail (`clear: true` resets). Renders inline Studio card. |
| **Analysis & Grammar** | `perchance_get_primer`, `perchance_analyze` | Weld Core DSL primer; checks connected Weld tabs first, then Playwright/mirrors for AST lint, usage search, and variety stats. Renders inline Studio card. |
| **Companion Bridge** | `perchance_swarm` | Live browser tab actions via Weld userscript: `read_source`, `propose_edit`, `proposal_status`, `sample`, `findings`, `outline`, `find_usages`, `search`, `imports`, `html_map`. |
| **Deployment** | `perchance_deploy` | Companion-first single-file HTML deploy (`<= 4.00 MB`) with Playwright fallback. Renders inline Studio card. |

---

## Live Editing Workflows

### Mode 1: Autonomous Playwright Automation

```text
1. perchance_pull {name}                               # cache mirror under ${PLUGIN_DATA}
2. perchance_analyze {name}                            # AST syntax & code health scan
3. perchance_start {name, collabKey}                   # Firefox session (default)
4. perchance_status                                    # verify collab sync & docsReady
5. perchance_edit {changes: [{oldString, newString}]}  # surgical edits + Yjs settle
6. perchance_logs {clear: true}                        # check syntax/runtime errors
7. perchance_snapshot -> perchance_interact            # drive UI clicks/inputs
8. perchance_stop                                      # close session
```

### Mode 2: Supervised Companion Bridge (`127.0.0.1:8765`)

When Perchance is open in your browser with the Weld Companion userscript:

- Run `perchance_status` (or open **Perchance Studio**) to inspect connected tabs.
- Use `perchance_swarm` (`propose_edit`) to send visual diffs to the Weld drawer for one-click approval without Cloudflare hurdles.

---

## Single-File Bundle Deployment (`<= 4.00 MB`)

Deployment runs **Companion-first with Playwright fallback**: if a matching Weld tab is connected on `127.0.0.1:8765`, it proposes the bundle directly into the open tab; otherwise it launches headless Firefox, authenticates with `collabKey`, writes to the target pane, and verifies Yjs settlement.

### Option A: MCP Tool (`perchance_deploy`)

```javascript
await perchance_deploy({
  file: "dist/index.html",
  pane: "output",
});
```

### Option B: CLI Runner (`scripts/deploy.js`)

```bash
npm run deploy:prepare   # lint, tests, build
npm run deploy:auto      # or: node <plugin-root>/scripts/deploy.js --file dist/index.html --name <slug>
```

### Environment Variables (`.env`, gitignored)

```env
PERCHANCE_URL=https://perchance.org/<slug>#edit:collab=YOUR_COLLAB_KEY
PERCHANCE_KEY=YOUR_COLLAB_KEY
```

---

## Verification Checklist

- [ ] `npm run deploy:prepare` passes (lint, tests, build).
- [ ] Single-file HTML bundle exists and is `<= 4.00 MB`.
- [ ] `perchance_deploy` or `deploy.js` reports successful Yjs settlement.
- [ ] Live reload verified via `perchance_refresh` or browser.
