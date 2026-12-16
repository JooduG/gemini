# Perchance Generator Iframe Constraints (Probed Ground Truth)

Generators hosted on `perchance.org` do **not** run on `perchance.org`. The host page embeds generator code inside a cross-origin iframe at `https://<publicId>.perchance.org/<generatorName>`. Treat every constraint below as a hard runtime boundary when targeting Perchance.

## 1. Verified Allowed vs. Blocked Capabilities

| Capability | Live Perchance Status | Engineering Implication |
| :--- | :--- | :--- |
| **WebGPU (`navigator.gpu`)** | **Allowed** | `requestAdapter()` and `requestDevice()` succeed. Default device limits are spec minimums (**256 MiB** `maxBufferSize`, **128 MiB** `maxStorageBufferBindingSize`); always inspect `adapter.limits` and pass clamped `requiredLimits` when models need larger buffers. |
| **Cross-Origin Isolation (`SharedArrayBuffer`)** | **Allowed (`true`)** | Document serves `document-isolation-policy: isolate-and-credentialless` and `origin-agent-cluster: ?1`. `SharedArrayBuffer` and shared `WebAssembly.Memory` work across main thread and Blob-URL workers. |
| **CSP (`Content-Security-Policy`)** | **None** | No CSP header or meta tag. External binary/Range fetches (`206`) to `cdn.jsdelivr.net` and `huggingface.co` succeed cleanly under `credentialless` COEP. |
| **OPFS (`navigator.storage.getDirectory()`)** | **Allowed** | Full read/write/list/remove works. Measured origin quota ~10.1 GiB on desktop preview, shared with IndexedDB/Dexie and Cache API. |
| **Chrome Built-in AI APIs** | **Blocked** | Host Permissions Policy blocks `language-model`, `semantic-embedder`, `summarizer`, `writer`, `rewriter`, `translator`, `language-detector`, `on-device-speech-recognition`. Never call these in production Perchance code. |
| **WebMCP (`navigator.modelContext`)** | **Blocked / Absent** | `allowsFeature('tools') === false` and `'modelContext' in navigator === false`. Use WebMCP only on `localhost` dev builds. |
| **Loopback (`127.0.0.1` / `localhost`)** | **Hard-Blocked** | Document header sets `permissions-policy: local-network=(), loopback-network=(), local-network-access=()`, overriding the iframe `allow` attribute. `fetch()` and `WebSocket` to localhost fail from inside the iframe. |
| **Clipboard & Notifications** | **Partial** | `clipboard-write` is **allowed**; `clipboard-read` and `notifications` are **blocked**. Use `<input type="file">`, drag-and-drop, or a paste box for imports. |
| **Media & UX APIs** | **Allowed** | `microphone`, `camera`, `fullscreen`, `picture-in-picture`, `screen-wake-lock`, `display-capture`, `window-management` are delegated (standard browser prompts and user-gesture rules still apply). |

## 2. Same-Origin Policy & Document Quirks

* **Web Workers from CDNs throw:** `new Worker("https://cdn.jsdelivr.net/...")` fails SOP inside the iframe. Always bootstrap external worker code through a same-origin Blob URL (`URL.createObjectURL(new Blob([...], { type: "text/javascript" }))`). Watch out for third-party libraries that spawn internal sub-workers directly from CDN URLs—test them live in the iframe.
* **Storage partitioning & origin stability:** IndexedDB (Dexie), OPFS, `localStorage`, and `kv-plugin` are partitioned to `<publicId>.perchance.org`. Normal saves do not change the subdomain hash; **renaming or forking** creates a new origin and orphans all stored data. Always maintain portable JSON export/import.
* **Shareable URLs:** `window.location.href` returns the unshareable subdomain iframe URL. Construct shareable links explicitly as `https://perchance.org/${generatorName}`.
* **Document ownership:** `index.html` is injected as body contents inside Perchance's wrapper (no direct `<head>` ownership except `$meta`; host `normalize.css` may be injected at boot; `DOMContentLoaded`/`load` are emulated).

## 3. Perchance Plugin Escape Hatches (Reference Ceilings)

* **Direct CDN vs. `superFetch`:** `superFetch` supports byte-exact binary responses (`ArrayBuffer`/`Blob`) and automatically bypasses its proxy for `jsdelivr`, `catbox`, `huggingface.co/.../resolve/`, and `raw.githubusercontent.com`. Prefer direct `fetch()` for those hosts; use `superFetch` only for third-party CORS-blocked endpoints.
* **`kv-plugin`:** Client-side IndexedDB on the same origin quota as Dexie/OPFS; skip it if the app already uses Dexie + OPFS.
* **`server-plugin`:** Use only for real multi-user/shared-room state (fixed 50 MiB total state per generator, 1 MiB max message, 50 ms handler CPU cap, 64 MiB V8 heap; sockets work only inside `perchance.org` frame chains).

## 4. Antigravity IDE Cooperation Pattern (Localhost vs. Live Iframe)

Because live Perchance blocks both WebMCP and `127.0.0.1` loopback, split dev automation cleanly around one shared internal hook module:

1. Define a single typed dev-hook module inside the app (`getState`, `seedScenario`, `stepRound`, `dumpDb`, `getTelemetry`).
2. **On `localhost` (Vite dev):** Register those hooks via WebMCP (`navigator.modelContext`) so Antigravity invokes them natively via `chrome-devtools-mcp --categoryExperimentalWebmcp`.
3. **On live `perchance.org`:** Expose the same hooks behind a gated window global (e.g., `window.__DEV_BRIDGE__`) and have Antigravity's `/browser` subagent call them via CDP `evaluate_script` on the inner `<publicId>.perchance.org` frame.
4. Keep any Chrome MV3 companion extension strictly **dev-only** (never a runtime dependency for normal users).
