---
name: ground-context
description: "Demand-paged context engineering, L1-to-L2 cache-miss escalation, skill write-back, MCP tool routing, and evidentiary tiers. Use when the user invokes /ground-context or asks to ground an answer in specific files, URLs, or docs; when an active domain skill is insufficient, contradictory, or causes repeated errors; when starting cross-cutting investigations; or when routing across context7-mcp, modern-web-guidance, deepwiki, firecrawl-mcp, or dev-database. Do NOT use for unsolicited pre-flight lookups when a local/global domain skill plus bounded code reads already answer the task, or for plugin lifecycle management (use plugin)."
---

# Ground Context & Demand-Paged Retrieval

Treat domain skills as an **L1 cache**. Solve tasks directly from the active domain skill and bounded local code reads first. Escalate to external documentation or archive storage **only on a cache miss**, then write the verified delta back into the skill before finalizing the fix.

## 0. Explicit User Mode (`/ground-context` / "ground context in X")

When the user invokes `/ground-context` or asks to ground an answer in specific sources:

1. **Read/Fetch Named Targets First**: Inspect the user's named files/codebase, URLs, libraries, or MCP sources via the Routing Matrix (defaulting to the active workspace + L1 skill if unspecified)—never answer from training memory alone.
2. **Cite & Tier Evidence**: Cite exact file paths, line numbers, symbols, or fetched excerpts, and label any gaps as `Inferences` or `Unknowns` (Section 3).
3. **Skip Write-Back for One-Off Q&A**: Do not edit L1 skills unless the user asks to persist the finding or a durable L1 gap is uncovered.

## 1. The Demand-Paged Context Loop (L1 -> L2 -> Write-Back)

Never run speculative pre-flight MCP searches when L1 already covers the task:

1. **L1 Check (Active Skill + Codebase Reality)**: Read the relevant domain skill first (project-local `.agents/skills/<domain>/` or global `.gemini/config/skills/<domain>/`, plus its `PITFALLS.md` if present), and ground against actual code via bounded `read_file` (`StartLine`/`EndLine`), `package.json`, build configs, or `graph-it`. If L1 covers the task, stop here and implement.
2. **Cache Miss (Identify the Deficit)**: Trigger escalation only when L1 lacks an API signature/pattern, conflicts with observed code/runtime behavior, or fails verification. Name the single missing fact before calling any tool.
3. **L2 Escalation (Single-Source Fetch)**: Query **one** targeted source from the Routing Matrix below—do not fan out across multiple MCP servers at once.
4. **Provisional Write-Back (Context Pinning)**: Before editing source code, distill the fetched answer into the target skill (project-specific rules -> `.agents/skills/<domain>/`; cross-project tooling like `tailwind` or `git` -> `.gemini/config/skills/<domain>/`) using the Write-Back Triage table below.
5. **Solve & Verify (Commit or Rollback)**: Implement the fix and run the workspace verification gate (e.g., `npm run verify` or runtime check). Keep the skill patch if verification passes; immediately correct or revert the provisional edit if it fails—never leave unverified guesses in L1.

### Write-Back Triage

| What Was Missing | Destination | Rule |
| :--- | :--- | :--- |
| **Recurring rule or API convention** | `SKILL.md` | 1–3 lines max; compress or replace stale lines instead of endlessly appending. |
| **Version quirk, edge case, or hallucination trigger** | `PITFALLS.md` | Triadic format (`Trigger` / `Wrong Behavior` / `Correct Behavior`) + `(Occurrences: N)`; increment `N` on repeats. |
| **Deep recipe or multi-block spec** | `references/<topic>.md` | Store the full spec and add a 1-line pointer in `SKILL.md`. |
| **One-off bug, typo, or transient task fact** | **Nowhere (Discard)** | Skip write-back and solve directly; do not pollute L1 with non-reusable trivia. |

## 2. L2 / L3 Escalation Routing Matrix

| Deficit / Cache Miss | Primary Tool / Skill | When to Escalate |
| :--- | :--- | :--- |
| **Library / SDK APIs & versions** | `context7-mcp` (`resolve-library-id`, `query-docs`) | Missing signatures, defaults, or version migrations (Svelte, Tailwind, Bits UI, Dexie, Vite, etc.) |
| **Modern HTML / CSS / Client JS / A11y** | `modern-web-guidance` (`npx -y modern-web-guidance@latest search/retrieve`) | Missing web-platform pattern for dialogs, popovers, CSS layout, container queries, view transitions, CWV, or sanitization |
| **External GitHub repo architecture** | `deepwiki` (`read_wiki_structure`, `ask_wiki_question`) | Inspecting internals of open-source dependencies or reference repos |
| **Raw technical docs / specs** | `firecrawl-mcp` (`firecrawl_scrape`, `firecrawl_search`) | Extracting clean markdown from external documentation pages |
| **Multi-step root-cause reasoning** | `mcp-sequentialthinking-tools` | Ambiguous bugs, conflicting constraints, or adaptive hypothesis revision |
| **Codebase call-graph / blast radius** | Workspace `graph-it` (when present) or parallel `research` subagents | "What calls this?", layer boundaries, or multi-module impact |
| **Historical "why" & cross-project recall (L3)** | `dev-database` (`search_archive`, `search`) | Past architectural trade-offs, milestone retrospectives, or cross-repo patterns absent from local markdown |

## 3. Evidentiary Tiers (Separate Facts from Assumptions)

Label claims accurately so training-weight guesses never masquerade as verified behavior:

1. **Hard Constraints**: Explicit user requirements, runtime limits, and non-negotiable invariants.
2. **Empirical Evidence**: Directly observed file paths, line numbers, tool outputs, or test runs. When synthesizing patterns across files, count occurrences (`seen: N of M`) and check `1–2` holdout cases.
3. **Inferences**: Logical extrapolations from partial reads—mark explicitly as inferred until verified.
4. **Unknowns**: Unverified variables—name the exact read, grep, or L2 fetch required to settle each one.

## 4. L3 Memory (`dev-database`) — On-Demand Policy

Keep `dev-database` strictly downstream of local markdown so stale vectors never override updated skills:

1. **No Mandatory Pre-Flight**: Do not query Pinecone on routine tasks when L1 skills and local files suffice.
2. **Cold Archive Recall**: Call `search_archive` when you need historical decision rationale ("why was X retired or shaped this way?").
3. **Milestone Archival Only**: Use `archive` at milestone close for retrospectives and trade-off rationales. Only `ingest` stable cross-project docs—never secrets, `.env`, scratchpads, or volatile WIP skill drafts.

## 5. Bright-Line Rules

- **Hard Stop on Truncation**: Whenever search or command output reports truncation (`...N more results not shown`, `truncated=true`), narrow filters recursively until 100% of matches are audited.
- **No Unbounded Reads**: Locate target symbols first, then read bounded line ranges instead of dumping large files into context.
- **Zero-Noise Grounding**: Cite exact file paths, line numbers, and symbols observed in this session—never fabricate symbols from memory.
- **No Unverified Write-Backs**: Treat every mid-task skill edit as provisional until code verification succeeds; revert immediately on failure.
- **Respect Skill Size Ceilings**: Keep `SKILL.md` lean (compress/replace obsolete lines or offload details to `PITFALLS.md` / `references/`) so L1 never degrades into noise.
