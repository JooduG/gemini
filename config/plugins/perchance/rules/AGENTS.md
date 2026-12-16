# Perchance Plugin Routing & Invariants

When working with Perchance.org generators, `.pjs` lists, or the `perchance` MCP server, enforce these invariants and load the matching on-demand skill:

- **Browser-Free First**: Run `perchance_pull` (`${PLUGIN_DATA}/mirrors/<name>`) and `perchance_analyze` before launching a live browser session (`perchance_start`, Firefox default).
- **Studio & Status**: Use `perchance_studio` to open the Perchance Studio UI (`aux_pane` / `global` sidebar) or `perchance_status` for unified Playwright + Companion Bridge (`127.0.0.1:8765`) health.
- **Collab Truth**: `#edit:collab=KEY` writes update the shared room (`saveState: "unsaved"`), not the public generator until the owner saves.
- **Synchronous Server Sandbox**: `<script type="text/x-server-plugin">` handlers are strictly synchronous (no `async`/`Promise`/`fetch`/`setTimeout`) and must read/write the 50 MiB `state: Uint8Array` via bounded `DataView` offsets.
- **Bundle Ceiling**: Single-file HTML bundles deployed to Perchance must stay `<= 4.00 MB` (`MAX_BUNDLE_BYTES`).
- **On-Demand Skill Routing**: Load `perchance-editor` (MCP tools, Perchance Studio, Companion Bridge, and single-file deployment), `perchance-platform` (DSL & execution phases), `perchance-plugin-text` (`generateText`), `perchance-plugin-image` (`generateImage`), `perchance-server-plugin` (`createServerSocket`), or `perchance-storage` (`upload-plugin` & `kv-plugin`) before writing domain code.
