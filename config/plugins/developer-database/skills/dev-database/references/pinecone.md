# Pinecone Vector Reference

Target index: `knowledge-library` (1024-dimension cosine serverless index), accessed with `X-Pinecone-Api-Version: 2025-04`.

- **Documents Index Warning**: Do not convert `knowledge-library` to a Pinecone `2026-07` Documents index without migrating `developer-database.js` from `/embed` + `/query` + `/vectors/*` (`2025-04`) to `/namespaces/{ns}/documents/*` (`2026-07`).

## 1. Namespace Taxonomy

- **`<project>`**: Auto-detected from `package.json` name, `.git/config` remote, or directory basename. Holds `category: "docs"` (`.md`) and `category: "src"` (production source, excluding `*.test.*` / `*.spec.*`).
- **`global.docs`**: Cross-project platform standards and reference specs.
- **`search` behavior**: Queries `[<project>, "global.docs"]` in parallel by default unless `namespaces` is explicitly provided.

## 2. Integrated Inference & Reranking

| Model | Role | Limits / Dimensions | Notes |
| :--- | :--- | :--- | :--- |
| `multilingual-e5-large` | Default embedder (`knowledge-library`) | 1024d, **507** max tokens, batch <= 96 | Engine chunks at `1,600` chars (`200` overlap) and batches at `25` to stay under TPM/token limits. |
| `llama-text-embed-v2` | Long-context embedder | 1024d default (384–2048d), 2,048 tokens | Available for new indexes needing longer windows. |
| `bge-reranker-v2-m3` | Optional `/rerank` (`rerank: true`) | 1,024 tokens, batch <= 100 | Re-scores top cross-namespace cosine candidates (`return_documents: false`, `truncate: "END"`). |

Always pair `input_type: "passage"` during `ingest` with `input_type: "query"` during `search`. Allow 5–10s after `ingest` for serverless write visibility.

## 3. Flat Metadata & Filter Operators

Pinecone rejects nested metadata objects (HTTP 400). Metadata must be flat strings, numbers, booleans, or string arrays (`source`, `category`, `chunk_index`, `indexed_at`, `content`). On serverless indexes, metadata fields auto-index on upsert and must not be declared in a schema builder.

Supported filter operators: `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$exists`, `$and`, `$or`. Flat `{ category: "docs" }` inputs to `search` are normalized to `{ category: { $eq: "docs" } }`.
