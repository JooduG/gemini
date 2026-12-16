# Upstream `sveltejs/ai-tools` Issue Protocol

## 1. Capture a Minimal Reproduction

1. Reduce the before/after code to the smallest example that preserves the mistake (generic names, no project secrets or chat history).
2. Run `svelte-autofixer` on the incorrect example if supported, and record whether it missed the issue, suggested an incorrect fix, or already reported it.
3. Prepare a title `Autofixer: detect <incorrect pattern>` with:
   - **Summary**: the mistake and why it matters.
   - **Incorrect code**: fenced minimal example.
   - **Expected code**: corrected example + brief explanation.
   - **Proposed detection and fix**: recognizable pattern + ambiguity notes.
   - **Current MCP behavior**: actual output (or `"not checked"` with reason).
   - **Environment**: Svelte, SvelteKit, MCP, and model versions when known.

## 2. Open the Issue (`gh` CLI or Browser Fallback)

1. Check `gh --version` and `gh auth status`, then search for duplicates:

   ```sh
   gh issue list --repo sveltejs/ai-tools --state all --search "<pattern keywords>" --limit 20
   ```

2. If no duplicate exists, write the body to a temporary Markdown file and create the issue:

   ```sh
   gh issue create --repo sveltejs/ai-tools --title "Autofixer: detect <incorrect pattern>" --body-file "<temporary-body-file>"
   ```

3. **Browser fallback** (if `gh` is unavailable or fails): build `https://github.com/sveltejs/ai-tools/issues/new?title=<encoded-title>&body=<encoded-body>` using `encodeURIComponent` and share the clickable URL (plus the body if the URL is too long).
