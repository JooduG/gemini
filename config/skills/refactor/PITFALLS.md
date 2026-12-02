# Refactor Skill Pitfalls

> **Tier 2 Scar Tissue**: Empirical failure modes recorded in Triadic Entry Format (`Trigger` / `Wrong Behavior` / `Correct Behavior`).

---

## 1. Prefix-Match Collisions During Bulk `edit_file` Renames (Occurrences: 1)

- **Trigger**: Renaming an exported constant or symbol across a file with `edit_file`.
- **Wrong Behavior**: Using a bare identifier as `Target` (e.g., `VOICE_CADENCE` -> `VOICE`) when another identifier in the same file shares that prefix (`VOICE_CADENCES` -> `VOICES`), and relying only on `npm run verify` without `npm run build` to catch broken Rolldown/Vite exports.
- **Correct Behavior**: Include surrounding syntax boundaries (e.g., `VOICE_CADENCE.`) in `Target` so prefix-sharing symbols are untouched, and run `npm run build` after renaming or removing exports.
