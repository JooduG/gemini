# Perchance Platform & Automation Suite (`perchance-plugin` v3.0.0)

Antigravity plugin for **Perchance.org** development, AST static analysis, live Playwright/Companion Bridge automation, single-file bundle deployment, and runtime specifications.

## Included Components

- **MCP Server (`perchance`)**: 17 model-facing tools + 4 app-only tools for browser-free mirrors (`perchance_pull` -> `${PLUGIN_DATA}/mirrors`), AST linting (`perchance_analyze`), Playwright Firefox sessions (`perchance_start`), surgical Yjs edits (`perchance_edit`), single-file bundle deployment (`perchance_deploy`), and Companion Bridge routing (`perchance_swarm`).
- **Perchance Studio MCP App (`ui://perchance/studio.html`)**: Single-file HTML UI (`dist/studio.html`) rendered in `aux_pane`, `global` sidebar, and inline chat cards (`perchance_status`, `perchance_analyze`, `perchance_logs`, `perchance_deploy`).
- **Sidecar (`perchance-companion-bridge`)**: Background loopback daemon (`127.0.0.1:8765`) connecting Antigravity to the browser Weld Companion userscript.
- **Rules (`rules/AGENTS.md`)**: Active routing and safety invariants when the plugin is enabled.
- **6 Domain Skills (`skills/`)**:
  1. `perchance-editor`: 17-tool MCP server manual, Perchance Studio, Companion Bridge, and `<= 4.00 MB` bundle deployment.
  2. `perchance-platform`: Engine execution phases, DSL syntax, `.evaluateItem` vs `.selectOne`, `$meta.dynamic`, and auxiliary plugins.
  3. `perchance-plugin-text`: `root.generateText()` (`ai-text-plugin`) streaming, `startWith`, `stopSequences`, and KV prefix caching.
  4. `perchance-plugin-image`: `root.generateImage()` (`text-to-image-plugin`) resolution constraints, CFG, negative prompts, and reference images.
  5. `perchance-server-plugin`: `root.createServerSocket()` (`server-plugin`) synchronous V8 sandbox, 50 MiB `DataView` binary state, and ticketed jobs.
  6. `perchance-storage`: `upload-plugin` CDN hosting, editable text files (`editKey`), and `kv-plugin` IndexedDB storage.
