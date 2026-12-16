# Perchance Server Plugin Known Pitfalls

> **Tier 2 Empirical Scar Tissue**: Read this ledger before writing `<script type="text/x-server-plugin">` handlers or binary `state` layouts.

---

## Failure Parables

### `[PF-001]` `async` / `Promise` Inside Server Handlers (Occurrences: 3)

- **Trigger**: Writing `async function`, `Promise`, `fetch()`, or `setTimeout()` inside `<script type="text/x-server-plugin">`.
- **Wrong Behavior (Root Cause)**: The server sandbox is strictly synchronous; async primitives fail or are undefined.
- **Correct Behavior (Prevention Rule)**: Keep all server handlers 100% synchronous and delegate async AI/CDN work to `jobs.*` (`jobs.generateText`, `jobs.generateImage`, `jobs.upload`).

---

### `[PF-002]` Decoding Entire 50 MiB `state` Buffer (Occurrences: 2)

- **Trigger**: Calling `JSON.parse` or scanning the full 50 MiB `state: Uint8Array` per message or reconnect.
- **Wrong Behavior (Root Cause)**: Full-buffer iteration exceeds the 50 ms per-event CPU ceiling and kills the server with `1011`.
- **Correct Behavior (Prevention Rule)**: Read and write only bounded byte offsets via `DataView`.

---

### `[PF-003]` Persisting Ephemeral `conn.id` (Occurrences: 2)

- **Trigger**: Storing `conn.id` in `state` across hibernations or server restarts.
- **Wrong Behavior (Root Cause)**: Server restarts close sockets with code `1012` and issue new connection IDs.
- **Correct Behavior (Prevention Rule)**: Key persisted records by stable user or author identity, never `conn.id`.

---

### `[PF-004]` Advancing Length Headers Before Payload Writes (Occurrences: 2)

- **Trigger**: Writing a record count or length header before writing the payload bytes into `state`.
- **Wrong Behavior (Root Cause)**: A mid-handler CPU timeout leaves a torn write with a header pointing at uninitialized bytes.
- **Correct Behavior (Prevention Rule)**: Write payload bytes first, then commit the version/length header last.

---

### `[PF-005]` Reconnect Loops During `4429` Quarantine (Occurrences: 1)

- **Trigger**: Tightly reconnecting after repeated `1011` server crashes trigger quarantine (`4429`).
- **Wrong Behavior (Root Cause)**: Rapid reconnects extend quarantine backoff.
- **Correct Behavior (Prevention Rule)**: Honor `4429` retry delays and fix crashes/CPU bottlenecks in the local QuickJS emulator before redeploying.
