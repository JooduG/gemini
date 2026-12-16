# Unified 5-Stage Release Protocol

## 1.0 Stages

```text
[1. Pre-Flight] -> [2. Production Build] -> [3. Git Tagging] -> [4. Remote Sync & Deploy] -> [5. Changelog & Handoff]
```

### Stage 1: Pre-Flight Verification

1. **Working Tree**: Run `git status` to verify no untracked debris in the root.
2. **Quality & Hooks**: Run `npm run test:hooks` and `npm run verify` (lint, format, types, unit tests).
3. **Secret Sweep**: Confirm no `.env` credentials or API tokens appear in the diff.

### Stage 2: Production Build & Bundle Ceiling

1. Run `npm run build` (`vite-plugin-singlefile`) to produce `dist/index.html`.
2. Confirm the bundle is self-contained and strictly `<= 4.00 MB` (`MAX_BUNDLE_BYTES`).

### Stage 3: Git Packaging & Tagging

1. Audit recent history (`git log -n 5 --oneline`).
2. Commit release changes and tag when cutting a versioned release (`git tag -a v<version> -m "Release v<version>"`).

### Stage 4: Remote Sync & Deployment

1. Push branch/tags (`git push origin main --tags` or open PR via `gh pr create`).
2. Deploy via `perchance_deploy` or `npm run deploy:auto`, then verify live reload (`perchance_refresh` or browser).

### Stage 5: Roadmap & Changelog Reconciliation

1. Remove shipped items from `ROADMAP.md` and record the release in `CHANGELOG.md`.
2. Report the target, commit SHA/tag, remote sync status, and bundle size.

---

## 2.0 Release Anti-Patterns

- **Unverified Bundle**: Deploying without checking `dist/index.html` size and runtime output.
- **Dirty Tree**: Tagging or pushing uncommitted local changes.
- **Bypassed Gates**: Skipping `npm run verify` or hook tests before release.
