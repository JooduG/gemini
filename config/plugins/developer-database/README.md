# Developer Database (`developer-database-plugin`)

Dual-layer developer database uniting a **Pinecone** vector knowledge base with **Supabase** relational cold storage and an interactive **Database Explorer** MCP App.

## Components

- **MCP v2 Server (`developer-database-plugin_developer-database`)**:
  - `explorer`: Interactive Database Explorer UI (`aux_pane` + `global` entrypoints) for inspecting Pinecone namespaces, running/pruning semantic searches, browsing `development_logs`, and attaching context to chat.
  - `search`, `ingest`, `status`, `prune`, `archive`, `search_archive`: Quiet background tools with `structuredContent` support, `1,600`-char chunking (`200`-char overlap), optional `bge-reranker-v2-m3` reranking, and automated Supabase keepalive pings.
- **Credentials (`${PLUGIN_DATA}/.env`)**: Loaded via `--data-dir=${PLUGIN_DATA}` (`PINECONE_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY`).
- **Rules (`rules/AGENTS.md`)**: Secret quarantine and namespace protection invariants.
- **Skill (`skills/dev-database/`)**: Unified `dev-database` skill with `PITFALLS.md` and `references/{pinecone,supabase}.md`.

## Development & Verification

```powershell
npm install
npm run build:app
npm test
```
