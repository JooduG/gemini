# Developer Database Routing & Invariants

When querying or updating the developer database via `developer-database-plugin_developer-database` (`explorer`, `search`, `ingest`, `status`, `prune`, `archive`, `search_archive`), enforce these invariants:

- **Secret Quarantine**: Never ingest or archive `.env` variables, API keys, tokens, or high-entropy secrets into Pinecone or Supabase. Store plugin credentials in `${PLUGIN_DATA}/.env`.
- **Namespace Protection**: The Pinecone vector index is partitioned into `<project>` (`category: "docs"` and `"src"`) and `global.docs`. Never wipe or prune a namespace with `deleteAll: true` without an explicit user directive.
- **On-Demand Skill Routing**: Load `dev-database` for Pinecone vector queries (`references/pinecone.md`), Supabase `development_logs` / RLS (`references/supabase.md`), and the Database Explorer UI.
- **Archive Disambiguation**: `archive` is strictly for Supabase milestone logs/retrospectives when explicitly requested. When the user asks to archive local files, move them to `C:\Users\johng\.gemini\archive` instead.
