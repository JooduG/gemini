<script>
  import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
  import { onMount } from "svelte";

  let view = $state("radar");
  let report = $state(null);
  let studioState = $state({ history: [], pitfalls: [] });
  let hostCaps = $state({});
  let statusMsg = $state("");

  const app = new App({ name: "Svelte 5 Workbench", version: "2.0.0" }, {});

  // Register handlers BEFORE app.connect()
  app.ontoolinput = () => {
    statusMsg = "Scanning...";
  };
  app.ontoolresult = (result) => {
    statusMsg = "";
    const sc = result?.structuredContent;
    if (!sc) return;
    if (sc.view) view = sc.view;
    if (sc.view === "studio") {
      studioState = { history: sc.history || [], pitfalls: sc.pitfalls || [] };
    } else {
      report = sc;
    }
  };
  app.onhostcontextchanged = (ctx) => {
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  };

  onMount(async () => {
    await app.connect();
    hostCaps = app.getHostCapabilities() || {};
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

    if (view === "studio" && studioState.history.length === 0) {
      try {
        const res = await app.callServerTool({ name: "workbench_get_state", arguments: {} });
        if (res?.structuredContent) {
          studioState = res.structuredContent;
        }
      } catch {
        // Ignore if unavailable
      }
    }
  });

  async function openFile(filePath) {
    try {
      const uri = `file:///${filePath.replace(/\\/g, "/").replace(/^\/+/, "")}`;
      await app.request({
        method: "com.google.antigravity/toggle-aux-pane",
        params: { tabType: "fileView", uri },
      });
    } catch {
      statusMsg = "File preview not supported on this surface.";
    }
  }

  async function queueFix(fileEntry) {
    const summary = `Fix Svelte 5 violations in ${fileEntry.file}:\n` + fileEntry.findings.map((f) => `- [${f.id}] line ${f.line}: ${f.message}`).join("\n");
    if (hostCaps?.updateModelContext) {
      await app.updateModelContext({ content: [{ type: "text", text: summary }] });
      statusMsg = "Attached diagnostics to your next prompt.";
    } else if (hostCaps?.message) {
      await app.sendMessage({ content: [{ type: "text", text: summary }] });
    }
  }

  async function launchBackgroundSweep() {
    if (!hostCaps?.message) return;
    await app.sendMessage({
      content: [{ type: "text", text: "Run a Svelte 5 sweep audit across src/ and summarize P0/P1/P2 findings." }],
      _meta: { "com.google.antigravity/message": { target: "new" } },
    });
    statusMsg = "Started background sweep.";
  }
</script>

<main class="wb-root">
  <header class="wb-header">
    <strong>Svelte 5 Workbench</strong>
    <span class="wb-badge">{view.toUpperCase()}</span>
  </header>

  {#if statusMsg}
    <p class="wb-status">{statusMsg}</p>
  {/if}

  {#if view === "studio"}
    <section class="wb-section">
      <div class="wb-row">
        <h3>Pitfall Graduation Tracker</h3>
        {#if hostCaps?.message}
          <button type="button" onclick={launchBackgroundSweep}>Launch Background Sweep</button>
        {/if}
      </div>
      {#if studioState.pitfalls.length === 0}
        <p class="wb-muted">No pitfalls recorded.</p>
      {:else}
        <ul class="wb-list">
          {#each studioState.pitfalls as p (p.id)}
            <li class="wb-item">
              <span><code>{p.id}</code> {p.title}</span>
              <span class="wb-badge">{p.occurrences}/4</span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="wb-section">
      <h3>Recent Audit History</h3>
      {#if studioState.history.length === 0}
        <p class="wb-muted">No audits recorded yet.</p>
      {:else}
        <ul class="wb-list">
          {#each studioState.history as h (h.timestamp)}
            <li class="wb-item">
              <span>{h.workspace}</span>
              <span>{h.errors} err / {h.warnings} warn</span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {:else if report}
    <section class="wb-metrics">
      <div class="wb-metric"><span>Scanned</span><strong>{report.scanned ?? 0}</strong></div>
      <div class="wb-metric"><span>Errors</span><strong class="wb-err">{report.errors ?? 0}</strong></div>
      <div class="wb-metric"><span>Warnings</span><strong class="wb-warn">{report.warnings ?? 0}</strong></div>
    </section>

    {#if view === "radar" && report.files?.length}
      <ul class="wb-list">
        {#each report.files as entry (entry.file)}
          <li class="wb-card">
            <div class="wb-row">
              <button type="button" class="wb-link" onclick={() => openFile(entry.file)}>{entry.file}</button>
              {#if hostCaps?.updateModelContext || hostCaps?.message}
                <button type="button" onclick={() => queueFix(entry)}>Queue Fix</button>
              {/if}
            </div>
            {#each entry.findings as f (`${f.id}-${f.line}`)}
              <div class="wb-finding"><code>[{f.id}]</code> L{f.line}: {f.message}</div>
            {/each}
          </li>
        {/each}
      </ul>
    {:else if report.errors === 0 && report.warnings === 0}
      <p class="wb-ok">All scanned Svelte files are clean.</p>
    {/if}
  {:else}
    <p class="wb-muted">Waiting for Svelte 5 scan results...</p>
  {/if}
</main>

<style>
  .wb-root {
    padding: 12px;
    font-family: var(--font-sans, system-ui, sans-serif);
    background: var(--color-background-primary, #111);
    color: var(--color-text-primary, #f4f4f5);
    font-size: 13px;
  }
  .wb-header, .wb-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .wb-header { border-bottom: 1px solid var(--color-border-primary, #27272a); padding-bottom: 8px; margin-bottom: 10px; }
  .wb-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
  .wb-metric { background: var(--color-background-secondary, #18181b); padding: 8px; border-radius: 6px; display: flex; flex-direction: column; }
  .wb-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
  .wb-card, .wb-item { background: var(--color-background-secondary, #18181b); padding: 8px; border-radius: 6px; }
  .wb-item { display: flex; justify-content: space-between; }
  .wb-badge { font-size: 11px; padding: 2px 6px; border-radius: 4px; background: var(--color-background-tertiary, #27272a); }
  .wb-err { color: var(--color-text-danger, #f87171); }
  .wb-warn { color: var(--color-text-warning, #fbbf24); }
  .wb-ok { color: var(--color-text-success, #4ade80); }
  .wb-muted, .wb-status { color: var(--color-text-secondary, #a1a1aa); font-size: 12px; }
  .wb-finding { font-size: 12px; margin-top: 4px; }
  .wb-link { background: none; border: none; color: inherit; text-decoration: underline; cursor: pointer; padding: 0; text-align: left; }
  button { cursor: pointer; }
</style>
