---
name: architect-blueprint
description: "Architectural design method for first-principles trade-off synthesis, dialectic evaluation, blast-radius auditing, NEW/EDIT/DELETE slicing (<= 5 files), and a non-canon feature proposal vault (references/). Use when designing subsystems, weighing competing architectures, slicing multi-file migrations, incubating brainstormed ideas, or promoting parked proposals into ROADMAP.md. Do NOT use for editing live production specs (README.md), in-place pruning (prune-expose/prune-execute), or prose cleanup (deslop-prose)."
---

# Architect Blueprint & Feature Proposals

> **Non-Canon Boundary**: Documents in `references/` are exploratory design proposals, NOT live system specs. Promote approved proposals explicitly into `ROADMAP.md` while checking alignment with `README.md` and `DESIGN.md`.

---

## 1. First Principles & Inversion Thinking

1. **Strip Accidental Complexity**: Separate true runtime constraints (bundle/memory limits, external API contracts, schema locks, project layer boundaries) from legacy conventions or speculative abstractions.
2. **Inversion**: Ask _"What coupling, state leak, or schema flaw would guarantee corruption or maintenance failure?"_ and eliminate those failure modes before designing helpers or UI.
3. **Constraint Lock (80/20)**: Lock the critical-path contract (layer boundary, data schema, or concurrency gate) first. Do not build peripheral wrappers before core invariants are verified.

---

## 2. Dialectic Synthesis & Trade-Off Framing

Evaluate competing directions head-to-head on identical axes (coupling, failure modes, testability, migration cost) instead of settling on vague compromises:

```text
[Thesis: Pattern A]  vs.  [Antithesis: Pattern B / Edge Case]
                              │
                              ▼
             [Synthesis: Conditional Boundary]
```

- State explicit conditional boundaries: _"Choose X when constraint A holds; choose Y when constraint B holds."_
- Check assumption framing for false dichotomies and XY problems.
- Resolve open architectural branches before writing implementation specs (or pair with `/grill-me` when formal design alignment is needed).

---

## 3. Blast Radius & Vertical Impact Slicing

Before editing across layers, audit ripple effects across four universal boundaries:

1. **State & Persistence**: Database/storage schema compatibility, migrations, and reactive store ownership.
2. **Trust & Security**: Untrusted input sanitization, auth/permission boundaries, secret quarantine, and data-exposure limits.
3. **Performance & Budget**: Bundle/memory ceilings, concurrency/queue limits, render cost, and layout stability.
4. **Downstream Consumers**: All module barrels, public exports, and unit/integration tests (update consumers directly; avoid speculative backwards-compatibility shims).

Map file changes using plain tokens (`NEW`, `EDIT`, `DELETE`):

| File | Action (`NEW` / `EDIT` / `DELETE`) | Rationale |
| :--- | :--------------------------------- | :-------- |

Partition migrations into independently verifiable vertical slices of **<= 5 files** each, verifying tests/lint after each slice.

---

## 4. Feature Proposal Vault (`references/`)

Manage parked feature ideas in a project-local proposal vault (`references/`):

1. **Park / Incubate**: Save new brainstormed ideas to `references/<kebab-case>.md` as non-canon, **code-agnostic** drafts capturing problem/motivation, conceptual mechanics, and open trade-offs/questions (avoid hardcoding workspace file paths, internal symbol names, or DB schemas so proposals stay valid across refactors).
2. **Browse**: Read parked proposal notes before proposing duplicate ideas.
3. **Evaluate**: Stress-test against Sections 1–3 constraints and `README.md`.
4. **Promote**: Move approved specs into `ROADMAP.md` and remove or archive superseded drafts from `references/`.
