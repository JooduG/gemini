# Developer Database Known Pitfalls & Scar Tissue

> **Tier 2 Empirical Scar Tissue**: Review before modifying ingestion, metadata filters, Supabase auth headers, or RLS policies.

---

## Failure Parables

### `[PF-001]` Stale Tool Names & Wrong MCP Server Name (Occurrences: 2)

- **Trigger**: Invoking `developer-database` MCP tools from skills or recipes.
- **Wrong Behavior**: Calling legacy names (`read_knowledge_base`, `write_knowledge_base`, `archive_log_entry`, `query_cold_storage`) or targeting `ServerName: "developer-database"`.
- **Correct Behavior**: Use `ServerName: "developer-database-plugin_developer-database"` and the canonical tools: `explorer`, `search`, `ingest`, `status`, `prune`, `archive`, `search_archive`.

---

### `[PF-002]` Secret Leaks in `mcp_config.json` or Vector Ingestion (Occurrences: 2)

- **Trigger**: Configuring plugin credentials or running `ingest` on a project root.
- **Wrong Behavior**: Hardcoding `PINECONE_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `mcp_config.json`, or indexing `.env` / `.pem` / `.key` files into Pinecone.
- **Correct Behavior**: Store live credentials in `${PLUGIN_DATA}/.env` (loaded via `--data-dir=${PLUGIN_DATA}`) and enforce `.env` / key-file exclusion in `#should_ignore`.

---

### `[PF-003]` Silent Chunk Truncation & Serverless Visibility Window (Occurrences: 2)

- **Trigger**: Ingesting large markdown or source files into `multilingual-e5-large` and immediately querying them.
- **Wrong Behavior**: Sending `8,000`-char chunks (silently truncated past `507` tokens by `truncate: "END"`) or assuming `0` search hits milliseconds after `ingest` means failure.
- **Correct Behavior**: Keep chunks `<= 1,600` chars with `200`-char overlap (`MAX_CHUNK_SIZE = 1600`), and wait 5–10 seconds for serverless partition indexing before probing.

---

### `[PF-004]` Nested Pinecone Metadata & Invalid Wipe Flags (Occurrences: 2)

- **Trigger**: Attaching metadata objects during upsert or pruning a namespace.
- **Wrong Behavior**: Passing nested JSON objects in vector metadata (causes 400 rejection) or passing `wipe_all: true` to `prune`.
- **Correct Behavior**: Keep vector metadata strictly flat (primitives or string arrays). Use `deleteAll: true` only when an explicit namespace wipe is requested.

---

### `[PF-005]` Supabase Opaque Keys Sent on `Authorization: Bearer` (Occurrences: 1)

- **Trigger**: Calling Supabase REST/Edge endpoints using new-format `sb_publishable_*` or `sb_secret_*` keys.
- **Wrong Behavior**: Sending `Authorization: Bearer sb_secret_...` — opaque keys are not JWTs and are rejected by PostgREST/pg_net.
- **Correct Behavior**: Always send opaque keys on the `apikey` header only; omit `Authorization: Bearer` unless passing a real JWT.

---

### `[PF-006]` Supabase RLS Policy Traps (Occurrences: 2)

- **Trigger**: Authoring Row-Level Security policies on exposed `public` tables.
- **Wrong Behavior**: Calling deprecated `auth.role()`, writing `UPDATE` policies without a matching `SELECT` policy (updates silently affect 0 rows), or trusting client-editable `user_metadata` for roles/tiers.
- **Correct Behavior**: Use `TO authenticated` / `TO anon` with `(select auth.uid()) = user_id`, pair `UPDATE` (`USING` + `WITH CHECK`) with `SELECT`, and store authorization claims in `app_metadata`.

---

### `[PF-007]` Opaque `fetch failed` & Raw HTML 5xx Error Pages (Occurrences: 1)

- **Trigger**: Handling network/DNS failures or Cloudflare 5xx HTML responses from Pinecone or Supabase `fetch(...)` calls.
- **Wrong Behavior**: Rethrowing bare `fetch failed` (hiding `ENOTFOUND` / paused-project causes) or dumping full HTML error pages into MCP tool results and Explorer UI banners.
- **Correct Behavior**: Surface `err.cause` (`code`, `hostname`) on network failures and collapse HTML error responses (`<!doctype` / `<html`) to `<title>` before returning errors.

---

### `[PF-008]` Domain Vocabulary Collision With "Memory" (Occurrences: 1)

- **Trigger**: Naming `developer-database-plugin` UI labels, skills, or tool descriptions.
- **Wrong Behavior**: Using _"Memory"_, _"Living Memory"_, or _"Memory Explorer"_, which collides with RPGlitch's in-game Past memories simulation domain.
- **Correct Behavior**: Use **Developer Database**, **Vector Index** / **Knowledge Base**, **Cold Storage**, and **Database Explorer**.
