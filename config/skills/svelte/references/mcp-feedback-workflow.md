# Svelte MCP Autofixer Feedback Workflow

Use this workflow when a user corrects a concrete, generalizable Svelte 5 or SvelteKit mistake (including `+page.ts`, `+layout.server.ts`, `+server.ts`, `hooks.server.ts`, or `svelte.config.js`) that `svelte-autofixer` missed, misdiagnosed, or gave unclear guidance on.

Do **not** file issues for changed product requirements, personal naming preferences, or unrelated app bugs. Always fix the user's code first.

---

## 1. Capture a Minimal Reproduction

1. Reduce the before/after code to the smallest generic example that preserves the mistake (no project secrets, credentials, or unrelated code).
2. Run `svelte-autofixer` (MCP tool or `npx @sveltejs/mcp svelte-autofixer`) on the incorrect example when that file type is supported, and record the actual output. Do not claim the tool missed something without running it.
3. If an existing diagnostic already covers the mistake clearly, follow it instead of filing. Only file a concrete gap (missed pattern, wrong suggested fix, or unclear diagnostic).

Prepare a title (`Autofixer: detect <incorrect pattern>`) and Markdown body with:

1. **Summary** — the mistake and why it matters.
2. **Incorrect code** — minimal fenced example with filename/type.
3. **User correction / expected code** — corrected example and brief explanation.
4. **Proposed detection and fix** — recognizable pattern, transformation/guidance, and ambiguous cases.
5. **Current MCP behavior** — actual output, or `"not checked"` with reason.
6. **Environment** — known Svelte, SvelteKit, MCP, and model versions (do not invent missing versions).

---

## 2. Deduplicate & File via `gh`

Check CLI auth (`gh --version` and `gh auth status`), and always pass `--repo sveltejs/ai-tools`:

```powershell
gh issue list --repo sveltejs/ai-tools --state all --search '<pattern keywords>' --limit 20
```

Inspect likely matches with `gh issue view <number> --repo sveltejs/ai-tools`. If an open issue already covers it, share that link instead of filing a duplicate. If a closed issue regressed, link the old issue in the new report.

Write the Markdown body to a temporary file (clean UTF-8 without BOM) and submit using `--body-file` so backticks and `$` are not mangled by the shell:

```powershell
gh issue create --repo sveltejs/ai-tools --title 'Autofixer: detect <incorrect pattern>' --body-file '<temp-body-file>'
```

---

## 3. Browser Fallback

If `gh` is unavailable or unauthenticated, URL-encode title and body (`encodeURIComponent` / `URLSearchParams`) into:

```text
https://github.com/sveltejs/ai-tools/issues/new?title=<encoded-title>&body=<encoded-body>
```

If the full body exceeds URL length limits, prefill the title + short summary and provide the full Markdown body in chat for the user to paste. Clarify whether the issue is already submitted or waiting for user submission, then resume the original task.
