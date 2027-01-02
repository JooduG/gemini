# Agent Skills Reference Guide (`SKILL.md`)

Agent Skills are modular, on-demand packages of domain knowledge, conventions, and executable procedures adhering to the [Open Agent Skills Standard](https://agentskills.io/home). They serve as targeted cheatsheets and runbooks that extend an agent's capabilities without polluting prompt context upfront.

---

## 1. Directory Structure & Taxonomy

A skill is structured as a directory bundle located within a `skills/` customization folder. While `SKILL.md` is the only mandatory file, standard subdirectories should be used to co-locate code, assets, and deep documentation:

```text
skills/<skill_name>/
├── SKILL.md            # Required: Main entrypoint with frontmatter and router (<200 lines target)
├── scripts/            # Optional: Deterministic Node.js or Python 3.10+ stdlib CLIs
│   ├── helper.py       # Executable verification or automation script
│   └── validate.js     # Verification or lint utility
├── references/         # Optional: Deep documentation and manual guides (1-hop)
│   └── guide.md        # Reference document loaded via progressive disclosure
├── assets/             # Optional: Copy-ready templates, token files, schemas, static data (legacy: resources/)
├── examples/           # Optional: Golden reference implementations & fixtures
└── evals/              # Optional: Offline CI/eval suites (evals.json, trigger-evals.json) — never loaded at runtime
```

### Standard Subdirectories

| Directory | Purpose | Usage Recommendation |
| :-- | :-- | :-- |
| **`scripts/`** | Executable utilities & deterministic code | Use for tasks requiring precise execution or automated verification. |
| **`references/`** | Specialized manuals & detailed specifications | Keep `SKILL.md` lightweight; move heavy tables, schemas, and docs here. |
| **`assets/`** | Templates, data schemas, and static assets | Store copy-ready tokens, schemas, and boilerplate (`resources/` is a legacy synonym). |
| **`examples/`** | Sample implementations and input/output fixtures | Provide concrete code patterns for the model to emulate. |
| **`evals/`** | Offline quality & trigger evaluation suites | Store `evals.json` and `trigger-evals.json`; **never loaded at runtime**. |

---

## 2. Main Instruction File (`SKILL.md`)

### 2.1 YAML Frontmatter Specification

Every `SKILL.md` file **must** begin with a YAML frontmatter block containing strictly two fields:

```yaml
---
name: <kebab-case-skill-name>
description: >-
  Describe what the skill does and when the agent should use it. Use third-person. Example: "Generates unit tests for Python code using pytest conventions. Use when writing or debugging test suites."

---
```

- **`name`** (`string`, required): Unique identifier in lowercase, hyphen-separated `kebab-case` matching the directory name.
- **`description`** (`string`, required): High-density third-person summary specifying **what** the skill does and **when** it triggers. The primary agent reads this description during session initialization to decide whether to activate the skill.
- **Active-Verb Naming & Domain Exceptions**: Prefer active-verb directory/skill names for procedural workflows (`customize-antigravity`, `ground-context`, `refactor`, `deslop-prose`, `graph-it`) so trigger intent is obvious at scan time. Retain concise noun names (`git`, `security`, `simulation`, `motion`, `audio`, `design`, `housekeeping`) only for established subsystem identities or standard platform tools.
- **Uniform Plugin Prefixes**: Prefix skills inside multi-skill plugins consistently with their domain namespace (`dev-*`, `egm-*`, `perchance-*`) so Level 1 discovery lists group cleanly by plugin.
- **Subway Map Topology Reviews**: When visualizing customization topologies for human review, render a functional **Subway Map** (`flowchart` grouped by capability/plugin transit lines rather than noisy disk paths) and explicitly confirm whether the diagram depicts **current** or **proposed** state.

### 2.2 The Trigger Triad Specification

Under default conditions, models suffer from a **56% under-triggering inertia**. To guarantee reliable activation without polluting frontmatter, structure `description` using the **Trigger Triad**:

1. **Action-Oriented Capability Statement**: An opening sentence in third-person impersonal voice naming exact mechanisms and outputs.
2. **Imperative Lexical Bait & Import-Path Anchors**: A middle clause opening with `"Use when..."` packed with concrete user intents, CLI commands, and **literal package import paths or filenames**.
3. **Negative Boundaries & Sibling Pointers**: A closing clause starting with `"Do NOT use for..."` establishing a hard perimeter and pointing to competing sibling skills.

#### Guarding Against Workflow Leakage

Never narrate ordered procedural steps in `description` (e.g. _"First run lint, then edit, then test"_). Summarizing execution steps in metadata causes the model to shortcut activation and execute a shallow summary from the system prompt without reading `SKILL.md` or its `references/` off disk.

### 2.3 Canonical Body Architecture & Freedom Tiers

Keep `SKILL.md` under **200 lines** (hard ceiling `500` lines), placing critical invariants in the **top 100 lines** so they survive session auto-compaction.

#### Freedom Tiers & Instruction Calibration

Match instruction specificity to task fragility, and explain _why_ a rule exists (_"Do X because Y causes Z"_) rather than relying on all-caps commands:

- **High Freedom**: Creative direction, open-ended synthesis, and aesthetic judgment.
- **Medium Freedom**: Layout heuristics, architecture patterns, and trade-off matrices.
- **Low Freedom (Exact)**: Mathematical invariants, contrast/luminance checks, schemas, and lint rules — offload these to deterministic `scripts/` outside the prompt.

A production-grade `SKILL.md` uses a tight router structure:

1. **Title & Mandatory Line-1 Scar Tissue Check**: Directs the agent to review co-located `PITFALLS.md`.
2. **Operating Modes**: Concrete workflows matching distinct user intents (e.g., Build Mode vs. Refactor / Audit Mode).
3. **Progressive Disclosure Routing**: A `Task Condition | Read File` table pointing 1-hop to `references/`, `assets/`, or `scripts/`.
4. **Non-Negotiable Guardrails (Low Freedom)**: Concise, why-driven invariants in the top 100 lines.
5. **Deterministic Verification Loop**: Exact CLI commands for `scripts/` with exit-code gates.
6. **Gotchas & When Not to Use**: Domain traps and explicit negative boundaries.

---

## 3. Canonical `SKILL.md` Blueprint Template

When authoring a new skill from scratch, follow this standardized blueprint:

````markdown
---
name: <skill-name>
description: <Third-person capability statement>. Use when <developer intents, commands, or codebase imports `import-path`>. Do NOT use for <adjacent domain> — use <sibling-skill> instead.
---

# <Skill Title>

<One-sentence summary of what the skill enables.>

> **Pre-Flight**: Read [PITFALLS.md](./PITFALLS.md) before modifying or auditing files in this domain.

## Operating Modes

Select the workflow matching the user's request before editing code:

### Build Mode

1. <Step 1 with concrete verification criterion>
2. <Step 2>

### Refactor / Audit Mode

1. Run `scripts/validate.js` (or `.py`) to surface mechanical anti-patterns immediately.
2. <Step 2>

## Progressive Disclosure Routing (1-Hop)

Read only the reference files required for the active task:

| Task Condition            | Read File               |
| :------------------------ | :---------------------- |
| <Condition A>             | `references/topic-a.md` |
| <Condition B>             | `references/topic-b.md` |
| <Static tokens / schemas> | `assets/tokens.json`    |

## Non-Negotiable Guardrails (Low Freedom)

1. **<Invariant 1>:** <Do X because Y causes Z.>
2. **<Invariant 2>:** <Do X because Y causes Z.>

## Deterministic Verification Loop

Before finalizing, run the bundled validator (JSON on `stdout`, diagnostics on `stderr`, exit `0` pass / `1` fail / `2` usage):

```bash
node scripts/validate.js --summary --format json
```

## Gotchas

- **<Trap 1>:** <Why it happens and how to avoid it.>

## When Not to Use

- Do not activate for <adjacent domain>; use `<sibling-skill>` instead.
````

---

## 4. Progressive Disclosure & One-Hop Reference Constraint

Skills adhere to a **three-stage progressive context model**:

1. **Discovery (Level 1)**: At session start, the agent indexes only metadata (`name` and `description`) into prompt memory (~80–100 tokens per skill).
2. **Activation (Level 2)**: When a user prompt matches a skill's description, the agent retrieves and reads `SKILL.md` via `view_file` (<500 lines).
3. **Deep Retrieval (Level 3)**: If a specific subtask requires deep manuals or schemas, the agent reads a leaf in `references/` on demand.

> [!IMPORTANT] **The One-Hop Rule**: `SKILL.md` must link directly to supporting leaves (`references/guide.md` or `scripts/check.js`). Never create multi-hop chains (`file-a.md` $\rightarrow$ `file-b.md` $\rightarrow$ `file-c.md`), as agents routinely halt after the first hop.

---

## 5. Agentic Script Engineering Contracts (`scripts/`)

Offloading deterministic work to executable scripts in `scripts/` keeps source code out of active prompt tokens. Production scripts in Antigravity must follow four engineering contracts:

1. **Zero-Dependency Node.js or Python 3.10+ Stdlib Executables**: Author scripts using standard Node.js/TypeScript or Python 3.10+ standard-library modules with zero external package installs and zero interactive `stdin` prompts.
2. **Exit-Code & Stream Contract**: Emit machine-readable JSON on `stdout`, diagnostics/progress on `stderr`, and use strict exit codes (`0` = pass, `1` = validation/lint failure, `2` = CLI usage error).
3. **Discovery-Then-Drill CLI Output**: Default to compact JSON output (`--summary --format json`) to prevent tool output truncation (>10K characters), and provide targeted drill-down flags (`--check ID` or `--offset`).
4. **Mandatory Dry-Run Preview**: Stateful or mutating operations must require a `--mode dry-run` flag before applying changes.
5. **Treat Scripts as Black Boxes**: In `SKILL.md`, instruct agents to execute scripts with `--help` or inspect their `stdout` rather than reading raw script source files into context.
6. **Schema Validation State Gates**: In multi-step or multi-agent workflows, use deterministic validation scripts (e.g. `node scripts/validate.js`) to assert that intermediate artifacts conform to required JSON schemas before allowing subsequent phases to proceed.
7. **Dynamic Context Injection (DCI)**: When operating in harnesses supporting backtick execution (e.g. `!node scripts/status.js --summary`), note that execution output can be injected inline at skill activation time to prime state before the agent's first turn.

---

## 6. The 5-Branch Skill Authoring & Extraction Protocols

Never attempt to author a skill from ungrounded human memory in a single one-shot pass (`[PF-009]`). People routinely omit the tacit judgment calls, intermediate validation checkpoints, and edge-case exceptions that make a workflow function (Polanyi's Paradox).

Instead, route across five empirical branches based on the available input:

### Branch A: Post-Task Transcript Extraction (`transcript.jsonl` Replay)

**When to use**: The user or agent has just successfully completed a real piece of knowledge work or engineering in the current conversation.

1. **Walk the Execution Trajectory**: Inspect the conversation steps or `.system_generated/logs/transcript.jsonl` sequentially. Do not ask the user to redescribe their process from memory.
2. **Extract Three Core Elements per Move**:
   - **Input State**: What file, data snippet, or error message was in front of the agent at that exact turn.
   - **Judgment Gate**: How the agent/user judged the output was good enough to proceed (the specific criteria separating acceptable from unacceptable results).
   - **Exception / Recovery**: What edge case emerged, what almost broke, and what correction was applied.
3. **Strip Human/Harness Overhead**: Cut out tool-hunting, copy-pasting between tabs, waiting pauses, and conversational chit-chat. Retain only deterministic production moves.
4. **Flag Checkpoints**: Identify consequential actions (e.g., publishing, modifying schemas, deleting data) and define human-in-the-loop checkpoints offering 3–5 curated options.
5. **Confirm with Playback**: Present a structured draft (`GOAL`, `INPUT`, `PROCESS`, `OUTPUT`, `EDGE CASES`) and ask: _"This is what I saw us do. What is wrong or missing?"_ Scaffold only after confirmation.

### Branch B: Example-Driven Reverse-Engineering (`seen`/`inferred`/`unknown` + Blind Holdouts)

**When to use**: The user has finished output artifacts (documents, PRs, designs, newsletters) rather than an active conversation log.

1. **Select Operational Mode**:
   - **Performance Mode**: 5–10 best and 5–10 worst examples ranked by a rate metric (conversion rate, click rate, test pass rate).
   - **Inspiration Mode**: 3–10 public high-performing examples from a respected peer or competitor.
   - **Style Mode**: 3–10 liked examples (no negative set; extracts voice, cadence, and structure).
2. **Enforce the Blind Holdout Protocol**:
   - Hold back 1–2 best examples **outside** the skill folder during pattern analysis. The synthesis agent must never inspect the holdout during extraction.
3. **Quantitative Pattern Tagging**:
   - Compare examples across dimensions: Opening, Structure, Length, Ask/CTA, Tone, Format.
   - Tag every observation strictly:
     - `seen (N of M)`: Directly verifiable with counts (e.g., _"4 of 5 best place links before paragraph 2; 0 of 5 worst do"_).
     - `inferred (approved)`: Probabilistic explanation of why a pattern works, verified with the operator.
     - `unknown`: Open questions that cannot be determined from available samples.
4. **Checkpoint Approval**: Present the tagged findings and proposed rules. Never build before user approval.
5. **Deterministic Rule Checker (`scripts/validate.js`)**:
   - If $\ge 3$ rules can be tested mathematically (word count, required headings, banned phrases, link positions), generate a standalone Node.js validation script.
6. **Holdout Verification**: Run the built skill against the blind holdout input in a fresh subagent and score rule adherence.

### Branch C: Idea-First Socratic Interview (`/grill-me` Process Probe)

**When to use**: The user has a conceptual idea for a workflow that has not yet been executed in chat and has no reference examples.

1. **Ground in Context First**: Before asking questions, scan existing workspace files, configurations, and sibling skills. Never ask the user a question the repository can answer.
2. **One Branch at a Time with Recommendations**: Use `ask_question` with a recommended default (`(Recommended)`) and an explicit technical rationale.
3. **Exhaust Decision Trees**: Resolve both branches of conditional splits before moving down the workflow.
4. **Pre-Scaffold Playback**: Confirm the structured summary before generating `SKILL.md`.

### Branch D: Deletion-Test Pruning & Clean-Room Subagent Eval

**When to use**: An existing skill is verbose, slow, or suffering from instruction drift.

1. **The Deletion Test**:
   - Evaluate every sentence and paragraph: _If removing this text would not change what the agent executes, delete it immediately._
   - Purge LLM no-ops: instructions the model already follows by default (_"think carefully"_, _"be professional"_), restated conventions, and conversational fluff.
   - Enforce Single Source of Truth: ensure rules exist in exactly one location (`references/` or `GEMINI.md`).
2. **Clean-Room Subagent Evaluation**:
   - Spawn an isolated subagent via `invoke_subagent` passing only the target skill directory and test input.
   - Assert:
     - Process runs in the exact declared order.
     - References in `references/` load on demand (one-hop only).
     - Deterministic scripts execute successfully and pass validation checks.

### Branch E: Source-to-Skill Distillation (Books, Specs & RFCs)

**When to use**: Compressing a large reference corpus (e.g., a 200+ page handbook, RFC, or design spec) into an executable skill package.

1. **Separate Triage from Mechanics**: Keep always-needed tactical triage, operating modes, and routing in a `<200`-line `SKILL.md`; move situational domain rules into `references/`, copy-ready tokens/templates into `assets/`, and deterministic math/linting into `scripts/`.
2. **Knowledge Decomposition & Provenance Table**: Map each source chapter/section to its target file, load tier (Tier 2 vs. Tier 3), freedom tier (High / Medium / Low), and **epistemic provenance** — explicitly distinguishing **Direct Primary Source** rules from **Externally Verified Companion** formulas (e.g., when source diagrams are non-text).
3. **Pre-Publication Quantitative Verification**: Mathematically verify every numeric scale, threshold, or formula _before_ baking it into `assets/` or `scripts/` (never trust illustrative book examples without checking).
4. **AI-Cliché Calibration**: Identify where mechanical application of source rules would produce generic AI-default output, and add explicit anti-cliché guardrails.

---

## 7. Open Ecosystem Discovery & Sanitization Gate (`find-skills`)

When extending agent capabilities or searching for existing solutions, follow the **Three-Tier Discovery Sequence**:

1. **Tier 1 (Local Customizations)**: Inspect installed plugins via `lsrpc GetAllPlugins` (piped through `jq`) and workspace `.agents/skills/`.
2. **Tier 2 (Official Marketplace)**: Call `search_marketplace` with 1–3 keywords. If an official plugin exists, emit `<plugin-card catalog-id="...">` for 1-click install.
3. **Tier 3 (Open Agent Skills — `skills.sh`)**:
   - Run `npx skills find <query>` or check `https://skills.sh/` leaderboard.
   - Apply quality gates: prefer packages with $\ge 1\text{K}$ installs and reputable maintainers (`vercel-labs`, `anthropics`, `microsoft`).
4. **The Antigravity Sanitization Pass**:
   - Third-party skills from Claude Code or open registries often violate Antigravity engine invariants. Upon importing any external skill:
     - Enforce **Standard Frontmatter** (`name`, `description`, optional `disable-model-invocation:`): strip `license:`, `author:`, etc. (`[PF-008]`).
     - Reformat `description` to a single-line **Trigger Triad** without `>-` or manual linebreaks (wrap in `"` if it contains a colon followed by a space) (`[PF-001]`, `[PF-002]`, `[PF-003]`).
     - Strip UTF-8 BOM if saved on Windows (`[PF-006]`).
     - Enforce **One-Hop Reference Boundary** (`[PF-004]`).
     - Scaffold a co-located `PITFALLS.md` with line-1 reference (`[PF-005]`).
