# Offline Evals, Trigger Optimization & Script Security

> **Offline CI / Eval Only**: Files in `evals/` are never loaded into agent context during normal runtime. Use them for clean-room quality benchmarking, description optimization, and pre-publication security checks.

---

## 1. Output-Quality Benchmark (`evals/evals.json`)

Validate that a skill measurably improves output quality over a baseline model using objective, verifiable assertions.

**Schema**:

```json
{
  "skill_name": "<kebab-case-skill-name>",
  "evals": [
    {
      "id": 1,
      "name": "<kebab-case-case-name>",
      "prompt": "<Realistic user prompt>",
      "expected_output": "<Concise summary of expected behavior>",
      "assertions": [
        "<Objective, verifiable assertion 1>",
        "<Objective, verifiable assertion 2>"
      ]
    }
  ]
}
```

### Clean-Room Execution Protocol

1. Run each prompt in an isolated subagent (`with_skill`: skill directory provided; `without_skill`: baseline without the skill).
2. Score every assertion binary (`pass` / `fail`) based on observed tool calls, file diffs, and command exit codes.
3. Require deterministic script invocations (when the skill bundles `scripts/`) to be explicitly asserted.

---

## 2. Trigger Optimization Harness (`evals/trigger-evals.json`)

Eliminate under-triggering and over-triggering by testing `SKILL.md` frontmatter `description` against a stratified query suite.

### Stratified 60/40 Split

- **Size**: ~20 realistic queries (10 positive, 10 hard **near-miss** negatives).
- **Split**: **60% train** (12 queries: 6 positive, 6 negative) / **40% validation** (8 queries: 4 positive, 4 negative).
- **Positive Mix**: Combine explicit skill mentions, implicit intent (_"make this look cleaner"_), casual phrasing, and multi-step requests.
- **Negative Mix**: Use hard near-misses from adjacent domains (e.g., backend SQL, build tooling, unrelated UI/copywriting) rather than trivial unrelated prompts.

**Schema**:

```json
{
  "skill_name": "<kebab-case-skill-name>",
  "split_policy": "60% train (12 queries: 6 positive, 6 negative) / 40% validation (8 queries: 4 positive, 4 negative); evaluate >=3 runs per query with trigger_rate threshold 0.5.",
  "queries": [
    {
      "id": 1,
      "split": "train",
      "should_trigger": true,
      "prompt": "<Realistic positive prompt>"
    },
    {
      "id": 7,
      "split": "train",
      "should_trigger": false,
      "prompt": "<Hard near-miss negative prompt>"
    }
  ]
}
```

### Iteration & Coexistence Protocol

1. Execute each query `>=3` times per iteration (`trigger_rate >= 0.5` counts as triggered).
2. Optimize `description` strictly on **train-set** misses without keyword overfitting.
3. Select the candidate `description` maximizing **validation** pass rate.
4. **Sibling Coexistence Testing**: Run `trigger-evals.json` alongside co-installed adjacent skills (e.g., workspace `/design` or `/tailwind`) to verify clean trigger boundaries before promoting updates.

---

## 3. Security & Trust-Boundary Checklist

Before enabling a skill across shared workspaces or CI runners:

1. **Zero-Network & Zero-Secret Audit**:
   - Confirm bundled scripts in `scripts/` import exclusively standard-library modules (Node.js built-ins or Python 3.10+ stdlib).
   - Verify zero undeclared outbound HTTP/socket calls and zero hardcoded secrets, tokens, or credentials.
   - Verify scripts do not write unexpected files outside declared `--out` or `tmp/**` paths.
2. **Repository Trust Boundary**:
   - Because Antigravity auto-discovers `.agents/skills/` and `~/.gemini/config/skills/` at session start, audit pull requests touching any file under `skills/` with the same code-review rigor applied to executable build scripts.
