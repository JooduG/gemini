---
name: dev-database
description: Dual-layer L3 developer database guide for Pinecone vector recall, Supabase relational cold storage, and the Database Explorer UI. Use on L1 cache misses when recalling historical architectural rationales or cross-project patterns (search_archive, search), archiving milestone logs (archive), ingesting stable cross-project docs (ingest, status, prune), tuning multilingual-e5-large or bge-reranker-v2-m3 queries, or designing Supabase PostgREST/RLS policies. Do NOT use as a pre-flight check when active domain skills or bounded local code reads already answer the task, or for local IndexedDB/Dexie persistence.
---

# Developer Database (Vector Index & Cold Storage)

Coordinates **L3 on-demand** semantic vector recall (**Pinecone**) and relational cold storage (**Supabase**) through the `developer-database-plugin_developer-database` MCP server.

## 1. Top Invariants

1. **Read Scar Tissue First**: Inspect [PITFALLS.md](./PITFALLS.md) before modifying ingestion pipelines, metadata filters, or Supabase RLS policies (`[PF-001]`–`[PF-006]`).
2. **Secret Quarantine**: Never pass `.env`, `.pem`, `.key`, or credential strings to `ingest` or `archive`. Live API keys belong exclusively in `${PLUGIN_DATA}/.env`.
3. **L3 Downstream of Local Markdown**: Never run `search` as a mandatory pre-flight step or let Pinecone vectors override active L1 domain skills (`SKILL.md`, `PITFALLS.md`) and bounded local reads. Escalate here only on an L1 miss for historical rationales or cross-project patterns.
4. **No Unscoped Wipes**: Never pass `deleteAll: true` to `prune` without an explicit user directive; prune by `source` or `filter` instead.

## 2. MCP Tool Routing (`developer-database-plugin_developer-database`)

| Tool | Purpose | Key Parameters |
| :--- | :--- | :--- |
| `explorer` | Open the interactive Database Explorer UI (`aux_pane` + `global`) | `tab` (`"overview"` \| `"vectors"` \| `"archive"`) |
| `search` | Semantic vector search across `<project>` and `global.docs` | `query` (req), `top_k`, `namespaces`, `filter`, `project`, `rerank` |
| `ingest` | Chunk and upsert `.md`/`.txt`/`.json`/`.js`/`.ts`/`.svelte` files | `paths` (req), `namespace`, `root`, `project` |
| `status` | Inspect Pinecone index stats, namespaces, and `.env` health | none |
| `prune` | Delete vectors by `source`, `filter`, or `deleteAll: true` | `namespace` (req), `source`, `filter`, `deleteAll` |
| `archive` | Persist a mission retrospective to Supabase `development_logs` | `session_id`, `task_slug`, `content` (req), `metadata`, `project` |
| `search_archive` | Query `development_logs` by keyword, slug, or project | `query`, `task_slug`, `limit`, `project` |

## 3. Domain References (1-Hop)

- **Pinecone Vector Space**: Chunking (`1,600` chars / `200` overlap), `2025-04` API, `multilingual-e5-large` vs `llama-text-embed-v2`, `bge-reranker-v2-m3`, flat metadata operators, and namespace isolation -> [references/pinecone.md](./references/pinecone.md).
- **Supabase Cold Storage & Security**: `development_logs` schema, opaque key (`sb_secret_` / `sb_publishable_`) `apikey` headers, PostgREST projections, and RLS invariants -> [references/supabase.md](./references/supabase.md).

## 4. Knowledge Base Lifecycle (L3 On-Demand)

1. **Recall (Cache Miss Only)**: Call `search_archive` when you need historical decision rationale ("why was X shaped or retired this way?") or `search` (with `rerank: true`) for cross-project patterns absent from local markdown.
2. **Inscribe (Stable Cross-Project Only)**: Write verified task deltas to local `SKILL.md` / `PITFALLS.md` first—do not `ingest` volatile WIP skill edits. Run `ingest` only for stable cross-project docs or deliberate knowledge base syncs (allow 5–10s for serverless write visibility).
3. **Archive (Milestone Close)**: Persist completed trade-offs, retrospectives, and verification results to Supabase via `archive`.
