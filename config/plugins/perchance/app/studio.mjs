import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const MAX_BYTES = 4 * 1024 * 1024;
const app = new App({ name: "Perchance Studio", version: "3.0.0" }, {});

const state = {
  mode: "studio",
  loading: false,
  error: "",
  generator: "",
  session: null,
  bridge: null,
  mirrors: [],
  analysis: null,
  logs: null,
  deploy: null,
  preflight: null,
  severityFilter: "all",
  usageQuery: "",
  deployFile: "dist/index.html",
  deployPane: "output",
  weldResult: null,
  deployOpen: false,
  logsOpen: false,
  caps: {},
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeSlug(input) {
  let raw = String(input ?? "").trim();
  if (!raw) return "";
  raw = raw.replace(/^https?:\/\/(?:www\.)?perchance\.org\//i, "");
  raw = raw.split(/[?#]/)[0];
  return raw.replace(/^\/+|\/+$/g, "").trim();
}

function applyPayload(payload) {
  if (!payload || typeof payload !== "object") return;
  if (payload.mode) state.mode = payload.mode;
  if (payload.view === "deploy") state.deployOpen = true;
  if (payload.view === "logs") state.logsOpen = true;
  if (payload.generator) state.generator = normalizeSlug(payload.generator);
  if (payload.session !== undefined) state.session = payload.session;
  if (payload.bridge !== undefined) state.bridge = payload.bridge;
  if (Array.isArray(payload.mirrors)) state.mirrors = payload.mirrors;
  if (payload.analysis !== undefined) state.analysis = payload.analysis;
  if (payload.logs !== undefined) state.logs = payload.logs;
  if (payload.deploy !== undefined) state.deploy = payload.deploy;
  if (payload.preflight !== undefined) {
    state.preflight = payload.preflight;
    if (payload.preflight?.file) state.deployFile = payload.preflight.file;
  }
  if (!state.generator) {
    const firstTab = Array.isArray(state.bridge?.tabs) ? state.bridge.tabs[0]?.generator : "";
    const firstMirror = Array.isArray(state.mirrors) ? state.mirrors[0]?.name : "";
    state.generator = normalizeSlug(firstTab || firstMirror);
  }
}

async function callAppTool(name, args = {}) {
  state.loading = true;
  state.error = "";
  render();
  try {
    const res = await app.callServerTool({ name, arguments: args });
    const raw = res?.content?.[0]?.text;
    const parsed = raw ? JSON.parse(raw) : {};
    if (res?.isError || parsed?.ok === false) {
      state.error =
        parsed?.userMessage ||
        parsed?.error ||
        "Action failed. Try again or check the generator name.";
    }
    return parsed;
  } catch (err) {
    state.error = String(err?.message || err);
    return null;
  } finally {
    state.loading = false;
    render();
  }
}

async function refreshState() {
  const data = await callAppTool("perchance_app_state");
  if (data) applyPayload(data);
  render();
}

async function runAnalyze(pull = false) {
  const slug = normalizeSlug(state.generator);
  if (slug) state.generator = slug;
  const data = await callAppTool("perchance_app_analyze", {
    name: slug || undefined,
    pull,
    query_identifier: state.usageQuery.trim() || undefined,
  });
  if (data) {
    state.analysis = data;
    if (data.generator) state.generator = normalizeSlug(data.generator);
  }
  render();
}

async function runLogs(opts = {}) {
  const data = await callAppTool("perchance_app_logs", opts);
  if (data) state.logs = data;
  render();
}

async function runDeploy(execute = false) {
  const data = await callAppTool("perchance_app_deploy_preflight", {
    file: state.deployFile.trim() || "dist/index.html",
    name: normalizeSlug(state.generator) || undefined,
    pane: state.deployPane,
    execute,
  });
  if (data) {
    if (data.preflight) state.preflight = data.preflight;
    if (data.bridge) state.bridge = data.bridge;
    if (data.deploy) state.deploy = data.deploy;
  }
  render();
}

async function runWeld(action, tab, extra = {}) {
  const slug = normalizeSlug(tab || state.generator);
  if (slug) state.generator = slug;
  const data = await callAppTool("perchance_app_weld", {
    action,
    tab: slug || undefined,
    ...extra,
  });
  if (data && data.ok !== false) {
    state.weldResult = { action, tab: slug, data: data.result || data };
  }
  render();
}

async function attachToChat(text) {
  if (!state.caps?.updateModelContext) return;
  await app.updateModelContext({
    content: [{ type: "text", text }],
  });
}

async function sendToChat(text) {
  if (!state.caps?.message) return;
  await app.sendMessage({
    role: "user",
    content: [{ type: "text", text }],
  });
}

function getKnownGenerators() {
  const tabs = Array.isArray(state.bridge?.tabs) ? state.bridge.tabs : [];
  const mirrors = Array.isArray(state.mirrors) ? state.mirrors : [];
  const map = new Map();

  for (const t of tabs) {
    if (!t?.generator) continue;
    map.set(t.generator, {
      name: t.generator,
      live: true,
      editable: Boolean(t.editor?.includes("open")),
      hasMirror: false,
    });
  }
  for (const m of mirrors) {
    if (!m?.name) continue;
    const existing = map.get(m.name);
    if (existing) {
      existing.hasMirror = true;
    } else {
      map.set(m.name, {
        name: m.name,
        live: false,
        editable: false,
        hasMirror: true,
      });
    }
  }
  return Array.from(map.values());
}

function renderWeldResult() {
  const wr = state.weldResult;
  const activeSlug = normalizeSlug(state.generator);
  if (!wr || (activeSlug && wr.tab && activeSlug !== wr.tab)) return "";
  const d = wr.data || {};
  const titleMap = {
    html_map: "Live HTML Map",
    outline: "Live Outline",
    imports: "Live Import Tree",
    sample: "Live Sample Rerolls",
  };
  let body = "";
  if (wr.action === "html_map") {
    const ids = Array.isArray(d.ids) ? d.ids : [];
    const funcs = Array.isArray(d.functions) ? d.functions : [];
    const roots = Array.isArray(d.rootCalls || d.rootProps) ? d.rootCalls || d.rootProps : [];
    const storage = Array.isArray(d.storageKeys) ? d.storageKeys : [];
    const hosts = Array.isArray(d.hosts) ? d.hosts : [];
    if (ids.length || funcs.length || roots.length || storage.length || hosts.length) {
      body = `<div class="kv-grid">
        <div class="item"><strong>DOM IDs (${ids.length})</strong><div class="muted mono">${esc(ids.slice(0, 20).join(", ") || "none")}</div></div>
        <div class="item"><strong>Functions (${funcs.length})</strong><div class="muted mono">${esc(funcs.slice(0, 20).join(", ") || "none")}</div></div>
        <div class="item"><strong>root.* (${roots.length})</strong><div class="muted mono">${esc(roots.slice(0, 20).join(", ") || "none")}</div></div>
        <div class="item"><strong>Storage / Hosts</strong><div class="muted mono">${esc([...storage, ...hosts].slice(0, 16).join(", ") || "none")}</div></div>
      </div>`;
    } else {
      body = `<pre class="mono" style="margin:0;white-space:pre-wrap;max-height:220px;overflow:auto;">${esc(JSON.stringify(d, null, 2))}</pre>`;
    }
  } else if (wr.action === "outline") {
    const lists = Array.isArray(d.lists) ? d.lists : [];
    const funcs = Array.isArray(d.functions) ? d.functions : [];
    const imps = Array.isArray(d.imports) ? d.imports : [];
    body = `<div class="actions">
      ${d.distinct_outputs ? `<span class="pill ok">~${esc(d.distinct_outputs)} outputs</span>` : ""}
      <span class="pill">${lists.length} lists</span>
      <span class="pill">${funcs.length} functions</span>
      <span class="pill">${imps.length} imports</span>
    </div>
    <div class="list">${lists.slice(0, 40).map((l) => `<div class="item mono">${esc(l.name)} (${esc(l.items ?? 0)} items) • line ${esc(l.line || "?")}</div>`).join("")}</div>`;
  } else if (wr.action === "imports") {
    const imps = Array.isArray(d.pulled_in) ? d.pulled_in : Array.isArray(d.imports) ? d.imports : [];
    body = `<div class="list">${imps.length ? imps.map((i) => `<div class="item mono">${esc(typeof i === "string" ? i : `${i.name} (${fmtBytes(i.bytes || 0)})`)}</div>`).join("") : `<div class="muted">No imports found.</div>`}</div>`;
  } else if (wr.action === "sample") {
    const samples = Array.isArray(d.samples) ? d.samples : Array.isArray(d.outputs) ? d.outputs : [];
    body = `${d.unique !== undefined ? `<div class="muted">Unique outputs: ${esc(d.unique)} / ${esc(d.count || samples.length)}</div>` : ""}
    <div class="list">${samples.length ? samples.slice(0, 20).map((s) => `<div class="item mono">${esc(typeof s === "string" ? s : JSON.stringify(s))}</div>`).join("") : `<pre class="mono" style="margin:0;white-space:pre-wrap;">${esc(JSON.stringify(d, null, 2))}</pre>`}</div>`;
  } else {
    body = `<pre class="mono" style="margin:0;white-space:pre-wrap;max-height:220px;overflow:auto;">${esc(JSON.stringify(d, null, 2))}</pre>`;
  }

  return `<div class="weld-panel">
    <div class="row">
      <strong>${esc(titleMap[wr.action] || wr.action)} (${esc(wr.tab)})</strong>
      <div class="actions">
        ${state.caps?.updateModelContext ? `<button class="btn" data-action="attach-weld">Send to Agent Chat</button>` : ""}
        <button class="btn" data-action="dismiss-weld" aria-label="Close">&times;</button>
      </div>
    </div>
    ${body}
  </div>`;
}

function renderAnalysisResult() {
  const a = state.analysis;
  if (!a || !a.ok) return "";
  const findings = Array.isArray(a.findings) ? a.findings : [];
  const filtered =
    state.severityFilter === "all"
      ? findings
      : findings.filter((f) => f.severity === state.severityFilter);
  const sourceLabel = a.source?.startsWith("weld:")
    ? "Live browser tab"
    : a.source?.startsWith("mirror:")
      ? "From local copy"
      : a.source?.startsWith("live:")
        ? "From headless browser"
        : a.source || "";

  if (a.mode === "usage") {
    return `<div class="card">
      <div class="row">
        <strong>Matches for <code>${esc(a.target)}</code> in ${esc(a.generator)} (${esc(a.count)})</strong>
        <span class="pill ${a.source?.startsWith("weld:") ? "ok" : ""}">${esc(sourceLabel)}</span>
      </div>
      <div class="list">${(a.hits || [])
        .slice(0, 60)
        .map((h) => `<div class="item mono">${esc(h.pane === "dsl" ? "Lists" : h.pane === "html" ? "HTML" : h.pane || "")}:${esc(h.line || "?")} ${esc(h.text || JSON.stringify(h))}</div>`)
        .join("")}</div>
    </div>`;
  }

  return `<div class="card">
    <div class="row">
      <div class="actions">
        <strong>Code Check</strong>
        <span class="pill ${a.source?.startsWith("weld:") ? "ok" : ""}">${esc(sourceLabel)}</span>
        ${a.distinctOutputs ? `<span class="pill">~${esc(a.distinctOutputs)} outputs</span>` : ""}
        <span class="pill err">${esc(a.counts?.error ?? 0)} errors</span>
        <span class="pill warn">${esc(a.counts?.warn ?? 0)} warnings</span>
        <span class="pill">${esc(a.lists?.length ?? 0)} lists</span>
        <span class="pill">${esc(a.functions?.length ?? 0)} functions</span>
      </div>
      <div class="actions">
        <input id="usage-input" type="text" placeholder="Find list/function usage..." value="${esc(state.usageQuery)}" />
        <button class="btn" data-action="analyze" ${state.loading ? "disabled" : ""}>Find</button>
        <select id="sev-filter">
          <option value="all" ${state.severityFilter === "all" ? "selected" : ""}>All issues</option>
          <option value="error" ${state.severityFilter === "error" ? "selected" : ""}>Errors only</option>
          <option value="warn" ${state.severityFilter === "warn" ? "selected" : ""}>Warnings only</option>
          <option value="info" ${state.severityFilter === "info" ? "selected" : ""}>Info only</option>
        </select>
      </div>
    </div>
    <div class="list">
      ${
        filtered.length
          ? filtered
              .slice(0, 80)
              .map(
                (f, idx) => `<div class="item">
                  <div class="row">
                    <span class="pill ${f.severity === "error" ? "err" : f.severity === "warn" ? "warn" : ""}">${esc(f.severity)} • ${esc(f.code || f.rule || "lint")}</span>
                    ${
                      state.caps?.updateModelContext
                        ? `<button class="btn" data-action="attach-finding" data-idx="${idx}">Send to Agent Chat</button>`
                        : ""
                    }
                  </div>
                  <div>${esc(f.message)}</div>
                  ${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ""}
                  ${f.line || f.pane ? `<div class="muted mono">${f.line ? `Line ${esc(f.line)} ` : ""}${f.pane ? `(${esc(f.pane === "dsl" ? "Lists" : f.pane === "html" ? "HTML" : f.pane)})` : ""}</div>` : ""}
                </div>`
              )
              .join("")
          : `<div class="muted">No issues matching the current filter.</div>`
      }
    </div>
  </div>`;
}

function render() {
  const root = document.getElementById("app");
  if (!root) return;
  root.className = state.mode === "inline" ? "studio inline" : "studio";

  const bridge = state.bridge || {};
  const tabs = Array.isArray(bridge.tabs) ? bridge.tabs : [];
  const bridgeOnline = Boolean(bridge.bridge && !bridge.error);
  const known = getKnownGenerators();
  const activeSlug = normalizeSlug(state.generator);
  const activeTab = tabs.find((t) => t.generator === activeSlug);
  const isLiveTab = Boolean(activeTab);

  const pre = state.preflight;
  const dep = state.deploy;
  const pct = pre && pre.exists ? Math.min(100, Math.round((pre.bytes / MAX_BYTES) * 100)) : 0;
  const meterClass = !pre?.withinLimit ? "err" : pct > 80 ? "warn" : "";

  const logs = state.logs || {};
  const running = Boolean(logs.running ?? state.session?.running);
  const syn = logs.syntaxErrors || [];
  const page = logs.pageErrors || [];
  const cons = logs.recentConsoleLines || [];

  root.innerHTML = `
    <div class="topbar">
      <div class="brand">
        <span>Perchance Studio</span>
        <span class="pill ${bridge.connected ? "ok" : bridgeOnline ? "warn" : ""}">${
          bridge.connected
            ? `● ${tabs.length} live tab${tabs.length === 1 ? "" : "s"}`
            : bridgeOnline
              ? "Bridge online · 0 tabs"
              : "Bridge offline"
        }</span>
        ${state.loading ? `<span class="pill warn">Working...</span>` : ""}
      </div>
      <button class="btn" data-action="refresh-state" ${state.loading ? "disabled" : ""}>Refresh</button>
    </div>

    ${
      state.error
        ? `<div class="error-banner"><span>${esc(state.error)}</span><button class="btn" data-action="dismiss-error" aria-label="Dismiss error">&times;</button></div>`
        : ""
    }

    <div class="card">
      <div class="row">
        <div class="gen-chips">
          ${
            known.length
              ? known
                  .map(
                    (g) => `<button class="chip ${g.name === activeSlug ? "active" : ""}" data-action="pick-gen" data-gen="${esc(g.name)}" title="${g.live ? (g.editable ? "Live tab (Editor open)" : "Live tab (Read-only)") : "Local copy"}">
                      ${g.live ? `<span class="dot live"></span>` : ""}${esc(g.name)}
                    </button>`
                  )
                  .join("")
              : `<span class="muted">No open tabs or local copies yet.</span>`
          }
        </div>
        <div class="actions">
          <input id="gen-input" type="text" placeholder="Open generator name or URL..." value="${esc(state.generator)}" />
          <button class="btn" data-action="analyze" ${state.loading ? "disabled" : ""}>Go</button>
        </div>
      </div>

      ${
        activeSlug
          ? `<div class="action-bar">
               <div class="actions">
                 <strong>${esc(activeSlug)}</strong>
                 <span class="pill ${isLiveTab ? "ok" : ""}">${
                   isLiveTab
                     ? activeTab.editor?.includes("open")
                       ? "Live tab · Editor open"
                       : "Live tab · Read-only"
                     : "Local copy"
                 }</span>
               </div>
               <div class="actions">
                 <button class="btn primary" data-action="analyze" ${state.loading ? "disabled" : ""}>Check Code</button>
                 ${
                   isLiveTab
                     ? `<button class="btn" data-action="weld-html-map" data-gen="${esc(activeSlug)}" ${state.loading ? "disabled" : ""}>HTML Map</button>
                        <button class="btn" data-action="weld-outline" data-gen="${esc(activeSlug)}" ${state.loading ? "disabled" : ""}>Outline</button>
                        <button class="btn" data-action="weld-imports" data-gen="${esc(activeSlug)}" ${state.loading ? "disabled" : ""}>Imports</button>
                        <button class="btn" data-action="weld-sample" data-gen="${esc(activeSlug)}" ${state.loading ? "disabled" : ""}>Sample 10x</button>`
                     : `<button class="btn" data-action="pull-analyze" ${state.loading ? "disabled" : ""}>Re-download</button>`
                 }
                 ${
                   state.caps?.message
                     ? `<button class="btn" data-action="ask-agent-gen">Ask Agent</button>`
                     : ""
                 }
               </div>
             </div>`
          : ""
      }
    </div>

    ${renderWeldResult()}
    ${renderAnalysisResult()}
    ${
      !state.weldResult && !(state.analysis && state.analysis.ok)
        ? `<div class="card"><div class="muted">Pick a generator above and click <strong>Check Code</strong>, <strong>HTML Map</strong>, or <strong>Sample 10x</strong> — or expand <strong>Deploy Bundle</strong> below to push a build.</div></div>`
        : ""
    }

    <details class="card drawer" id="deploy-drawer" ${state.deployOpen ? "open" : ""}>
      <summary class="card-head">
        <span>Deploy Bundle (&lt;= 4.00 MB)</span>
        <span class="pill">${bridge.connected ? "Via open browser tab" : "Via headless browser"}</span>
      </summary>
      <div class="row">
        <div class="actions">
          <input id="deploy-file" type="text" value="${esc(state.deployFile)}" placeholder="Full path to bundle (e.g. C:\\path\\to\\dist\\index.html)" />
          <select id="deploy-pane">
            <option value="output" ${state.deployPane === "output" ? "selected" : ""}>HTML panel (output)</option>
            <option value="model" ${state.deployPane === "model" ? "selected" : ""}>Lists panel (model)</option>
          </select>
          <button class="btn" data-action="deploy-check" ${state.loading ? "disabled" : ""}>Check Size</button>
          <button class="btn primary" data-action="deploy-run" ${state.loading || (pre && !pre.withinLimit) ? "disabled" : ""}>Deploy${activeSlug ? ` to ${esc(activeSlug)}` : ""}</button>
        </div>
      </div>
      ${
        pre
          ? `<div class="muted">${pre.exists ? `${fmtBytes(pre.bytes)} / 4.00 MB (${pct}%)` : esc(pre.userMessage || `File not found: ${pre.resolvedPath}`)}</div>
             <div class="meter"><div class="meter-fill ${meterClass}" style="width:${pct}%"></div></div>`
          : ""
      }
      ${
        dep
          ? `<div class="item">
               <div class="row"><strong>${dep.ok ? "Deployed" : "Deploy Failed"}</strong><span class="pill ${dep.ok ? "ok" : "err"}">${esc(dep.mode || "")}</span></div>
               <div class="muted">${esc(dep.generator || "")} (${esc(dep.pane || "output")}) • ${fmtBytes(dep.bytes || 0)} • ${esc(dep.ms || 0)} ms</div>
             </div>`
          : ""
      }
    </details>

    <details class="card drawer" id="logs-drawer" ${state.logsOpen || running ? "open" : ""}>
      <summary class="card-head">
        <span>Live Browser Logs</span>
        <span class="pill ${running ? "ok" : ""}">${running ? "running" : "idle"} • ${syn.length} syntax · ${page.length} runtime</span>
      </summary>
      <div class="actions">
        <button class="btn" data-action="logs-refresh" ${state.loading ? "disabled" : ""}>Refresh</button>
        <button class="btn" data-action="logs-reload" ${state.loading || !running ? "disabled" : ""}>Reload Preview</button>
        <button class="btn" data-action="logs-clear" ${state.loading || !running ? "disabled" : ""}>Clear</button>
        ${
          state.caps?.message && (syn.length || page.length)
            ? `<button class="btn primary" data-action="ask-fix-logs">Ask Agent to Fix Errors</button>`
            : ""
        }
      </div>
      <div class="list">
        ${syn.map((e) => `<div class="item mono">[syntax] ${esc(typeof e === "string" ? e : JSON.stringify(e))}</div>`).join("")}
        ${page.map((e) => `<div class="item mono">[page] ${esc(typeof e === "string" ? e : JSON.stringify(e))}</div>`).join("")}
        ${cons.slice(-40).map((c) => `<div class="item mono">${esc(typeof c === "string" ? c : JSON.stringify(c))}</div>`).join("")}
        ${
          !syn.length && !page.length && !cons.length
            ? `<div class="muted">${
                running
                  ? "No errors or console output captured yet."
                  : "No headless browser session is running right now."
              }</div>`
            : ""
        }
      </div>
    </details>
  `;

  const deployDrawer = root.querySelector("#deploy-drawer");
  if (deployDrawer) deployDrawer.addEventListener("toggle", () => { state.deployOpen = deployDrawer.open; });
  const logsDrawer = root.querySelector("#logs-drawer");
  if (logsDrawer) logsDrawer.addEventListener("toggle", () => { state.logsOpen = logsDrawer.open; });

  const genInput = root.querySelector("#gen-input");
  if (genInput) genInput.addEventListener("input", (e) => { state.generator = e.target.value; });
  const usageInput = root.querySelector("#usage-input");
  if (usageInput) usageInput.addEventListener("input", (e) => { state.usageQuery = e.target.value; });
  const sevSelect = root.querySelector("#sev-filter");
  if (sevSelect) sevSelect.addEventListener("change", (e) => { state.severityFilter = e.target.value; render(); });
  const deployFile = root.querySelector("#deploy-file");
  if (deployFile) deployFile.addEventListener("input", (e) => { state.deployFile = e.target.value; });
  const deployPane = root.querySelector("#deploy-pane");
  if (deployPane) deployPane.addEventListener("change", (e) => { state.deployPane = e.target.value; });

  root.querySelectorAll("[data-action]").forEach((el) => {
    el.addEventListener("click", async () => {
      const act = el.getAttribute("data-action");
      const gen = el.getAttribute("data-gen");
      if (act === "dismiss-error") {
        state.error = "";
        return render();
      }
      if (act === "refresh-state") return refreshState();
      if (act === "pick-gen" && gen) {
        state.generator = gen;
        state.weldResult = null;
        state.error = "";
        return runAnalyze(false);
      }
      if (act === "analyze") return runAnalyze(false);
      if (act === "pull-analyze") return runAnalyze(true);
      if (act === "weld-html-map") return runWeld("html_map", gen);
      if (act === "weld-outline") return runWeld("outline", gen);
      if (act === "weld-imports") return runWeld("imports", gen);
      if (act === "weld-sample") return runWeld("sample", gen, { sample_count: 10 });
      if (act === "dismiss-weld") {
        state.weldResult = null;
        return render();
      }
      if (act === "attach-weld" && state.weldResult) {
        await attachToChat(
          `Weld ${state.weldResult.action} for ${state.weldResult.tab}:\n${JSON.stringify(state.weldResult.data, null, 2).slice(0, 6000)}`
        );
      }
      if (act === "ask-agent-gen" && activeSlug) {
        await sendToChat(`Inspect and help me work on Perchance generator "${activeSlug}".`);
      }
      if (act === "logs-refresh") return runLogs({});
      if (act === "logs-reload") return runLogs({ refresh: true });
      if (act === "logs-clear") return runLogs({ clear: true });
      if (act === "deploy-check") return runDeploy(false);
      if (act === "deploy-run") return runDeploy(true);
      if (act === "attach-finding") {
        const idx = Number(el.getAttribute("data-idx"));
        const filtered =
          state.severityFilter === "all"
            ? state.analysis?.findings || []
            : (state.analysis?.findings || []).filter((f) => f.severity === state.severityFilter);
        const f = filtered[idx];
        if (f) {
          const loc = f.line ? ` (line ${f.line})` : "";
          await attachToChat(`Perchance ${f.severity} in ${state.generator}${loc}: ${f.message}`);
        }
      }
      if (act === "ask-fix-logs") {
        await sendToChat(
          `Fix these Perchance errors in ${state.generator || "the active generator"}:\n` +
            JSON.stringify({ syntaxErrors: syn.slice(0, 10), pageErrors: page.slice(0, 10) }, null, 2)
        );
      }
    });
  });
}

// Register lifecycle handlers BEFORE connect()
app.ontoolinput = ({ arguments: args }) => {
  if (args?.tab === "deploy") state.deployOpen = true;
  if (args?.tab === "logs") state.logsOpen = true;
  if (args?.generator) state.generator = args.generator;
  state.loading = true;
  render();
};

app.ontoolresult = (result) => {
  state.loading = false;
  if (result?.structuredContent) {
    applyPayload(result.structuredContent);
  }
  render();
};

app.ontoolcancelled = () => {
  state.loading = false;
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  await app.connect();
  const ctx = app.getHostContext();
  state.caps = app.getHostCapabilities() || {};
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  render();
  if (!state.bridge && !state.analysis && !state.logs) {
    await refreshState();
  }
}

init();
