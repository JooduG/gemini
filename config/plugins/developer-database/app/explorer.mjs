import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Database Explorer", version: "3.0.0" }, {});

const state = {
  tab: "overview",
  canUpdateContext: false,
  stats: null,
  statsError: null,
  config: null,
  recentLogs: [],
  logsError: null,
  vectorQuery: "",
  vectorNamespace: "",
  vectorCategory: "all",
  vectorTopK: 8,
  vectorRerank: false,
  vectorMatches: [],
  vectorError: null,
  vectorBusy: false,
  archiveQuery: "",
  archiveTaskSlug: "",
  archiveProject: "",
  archiveLimit: 15,
  archiveLogs: [],
  archiveError: null,
  archiveBusy: false,
  confirmPruneKey: null,
  statusMessage: "",
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== false && v !== null && v !== undefined) {
      node.setAttribute(k, v === true ? "" : String(v));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

function applyHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

function setTab(nextTab) {
  state.tab = nextTab;
  for (const btn of document.querySelectorAll(".tab")) {
    const active = btn.dataset.tab === nextTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  for (const panel of document.querySelectorAll(".panel")) {
    const active = panel.id === `panel-${nextTab}`;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  }
  render();
}

async function attachContext(text) {
  if (!state.canUpdateContext) return;
  await app.updateModelContext({ content: [{ type: "text", text }] });
  state.statusMessage = "Attached to next chat message.";
  render();
}

async function refreshOverview() {
  state.statsError = null;
  state.logsError = null;
  try {
    const statusRes = await app.callServerTool({ name: "status", arguments: {} });
    if (statusRes.structuredContent) {
      state.stats = statusRes.structuredContent.stats;
      state.config = statusRes.structuredContent.config;
    }
  } catch (err) {
    state.statsError = err?.message || String(err);
  }
  try {
    const logsRes = await app.callServerTool({
      name: "search_archive",
      arguments: { limit: 15, project: "" },
    });
    if (logsRes.structuredContent?.logs) {
      state.recentLogs = logsRes.structuredContent.logs;
      if (state.archiveLogs.length === 0) {
        state.archiveLogs = state.recentLogs;
      }
    }
  } catch (err) {
    state.logsError = err?.message || String(err);
  }
  render();
}

async function runVectorSearch() {
  const q = state.vectorQuery.trim();
  if (!q) return;
  state.vectorBusy = true;
  state.vectorError = null;
  state.confirmPruneKey = null;
  render();
  try {
    const args = {
      query: q,
      top_k: Number(state.vectorTopK) || 8,
      rerank: Boolean(state.vectorRerank),
    };
    if (state.vectorNamespace) args.namespaces = [state.vectorNamespace];
    if (state.vectorCategory !== "all") args.filter = { category: state.vectorCategory };
    const res = await app.callServerTool({ name: "search", arguments: args });
    if (res.isError) {
      state.vectorError = res.content?.[0]?.text || "Search failed.";
    } else {
      state.vectorMatches = res.structuredContent?.matches || [];
    }
  } catch (err) {
    state.vectorError = err?.message || String(err);
  } finally {
    state.vectorBusy = false;
    render();
  }
}

async function pruneSource(namespace, source) {
  const key = `${namespace}::${source}`;
  if (state.confirmPruneKey !== key) {
    state.confirmPruneKey = key;
    render();
    return;
  }
  state.confirmPruneKey = null;
  try {
    const res = await app.callServerTool({
      name: "prune",
      arguments: { namespace, source },
    });
    if (res.isError) {
      state.vectorError = res.content?.[0]?.text || "Prune failed.";
    } else {
      state.vectorMatches = state.vectorMatches.filter(
        (m) => !(m.namespace === namespace && m.metadata?.source === source),
      );
      state.statusMessage = `Pruned ${source} from ${namespace}.`;
    }
  } catch (err) {
    state.vectorError = err?.message || String(err);
  }
  render();
}

async function runArchiveSearch() {
  state.archiveBusy = true;
  state.archiveError = null;
  render();
  try {
    const args = {
      limit: Number(state.archiveLimit) || 15,
      project: state.archiveProject.trim(),
    };
    if (state.archiveQuery.trim()) args.query = state.archiveQuery.trim();
    if (state.archiveTaskSlug.trim()) args.task_slug = state.archiveTaskSlug.trim();
    const res = await app.callServerTool({ name: "search_archive", arguments: args });
    if (res.isError) {
      state.archiveError = res.content?.[0]?.text || "Archive query failed.";
    } else {
      state.archiveLogs = res.structuredContent?.logs || [];
    }
  } catch (err) {
    state.archiveError = err?.message || String(err);
  } finally {
    state.archiveBusy = false;
    render();
  }
}

function renderHealthPill() {
  const pill = document.getElementById("health-pill");
  if (!pill) return;
  const ok = Boolean(state.stats) && !state.statsError && !state.logsError;
  pill.className = `pill ${ok ? "pill-ok" : "pill-warn"}`;
  pill.textContent = ok
    ? `${state.stats.totalVectorCount ?? 0} vectors`
    : state.statsError || state.logsError || "Check config";
}

function renderOverview(root) {
  root.replaceChildren();

  if (state.statusMessage) {
    root.appendChild(el("div", { class: "pill pill-ok", text: state.statusMessage }));
  }
  if (state.statsError) {
    root.appendChild(el("div", { class: "error-banner", text: `Pinecone: ${state.statsError}` }));
  }
  if (state.logsError) {
    root.appendChild(el("div", { class: "error-banner", text: `Supabase: ${state.logsError}` }));
  }

  const nsEntries = Object.entries(state.stats?.namespaces || {});
  root.appendChild(
    el("div", { class: "grid-stats" }, [
      el("div", { class: "stat-card" }, [
        el("div", { class: "stat-label", text: "Total Vectors" }),
        el("div", { class: "stat-value", text: String(state.stats?.totalVectorCount ?? "—") }),
      ]),
      el("div", { class: "stat-card" }, [
        el("div", { class: "stat-label", text: "Namespaces" }),
        el("div", { class: "stat-value", text: String(nsEntries.length) }),
      ]),
      el("div", { class: "stat-card" }, [
        el("div", { class: "stat-label", text: "Dimensions / Metric" }),
        el("div", {
          class: "stat-value",
          text: state.stats ? `${state.stats.dimension} / ${state.stats.metric}` : "—",
        }),
      ]),
      el("div", { class: "stat-card" }, [
        el("div", { class: "stat-label", text: "Recent Logs" }),
        el("div", { class: "stat-value", text: String(state.recentLogs.length) }),
      ]),
    ]),
  );

  root.appendChild(
    el("div", { class: "section-head" }, [
      el("span", { class: "section-title", text: "Pinecone Namespaces" }),
      el("button", { class: "btn", text: "Refresh", onClick: refreshOverview }),
    ]),
  );

  if (nsEntries.length > 0) {
    const tbody = el("tbody");
    for (const [ns, info] of nsEntries) {
      tbody.appendChild(
        el("tr", {}, [
          el("td", {}, [
            el("button", {
              class: "ns-link",
              text: ns,
              onClick: () => {
                state.vectorNamespace = ns;
                setTab("vectors");
              },
            }),
          ]),
          el("td", { text: String(info.vectorCount ?? 0) }),
        ]),
      );
    }
    root.appendChild(
      el("div", { class: "card" }, [
        el("table", {}, [
          el("thead", {}, [el("tr", {}, [el("th", { text: "Namespace" }), el("th", { text: "Vectors" })])]),
          tbody,
        ]),
      ]),
    );
  } else {
    root.appendChild(el("div", { class: "card muted", text: "No namespaces reported." }));
  }

  if (state.config) {
    root.appendChild(
      el("div", { class: "section-head" }, [
        el("span", { class: "section-title", text: "Environment & Data Dir" }),
      ]),
    );
    root.appendChild(
      el("div", { class: "card" }, [
        el("div", { text: `Env file: ${state.config.envPath}` }),
        el("div", {
          class: "muted",
          text: `Pinecone key: ${state.config.hasPineconeKey ? "configured" : "missing"} | Supabase URL: ${state.config.hasSupabaseUrl ? "configured" : "missing"} | Supabase key: ${state.config.hasSupabaseKey ? "configured" : "missing"}`,
        }),
      ]),
    );
  }
}

function renderVectors(root) {
  root.replaceChildren();
  const nsList = Object.keys(state.stats?.namespaces || {});

  const nsSelect = el("select", {
    onChange: (e) => {
      state.vectorNamespace = e.target.value;
    },
  }, [
    el("option", { value: "", text: "All default namespaces", selected: state.vectorNamespace === "" }),
    ...nsList.map((ns) => el("option", { value: ns, text: ns, selected: state.vectorNamespace === ns })),
  ]);

  const catSelect = el("select", {
    onChange: (e) => {
      state.vectorCategory = e.target.value;
    },
  }, [
    el("option", { value: "all", text: "All categories", selected: state.vectorCategory === "all" }),
    el("option", { value: "docs", text: "docs", selected: state.vectorCategory === "docs" }),
    el("option", { value: "src", text: "src", selected: state.vectorCategory === "src" }),
  ]);

  const queryInput = el("input", {
    class: "grow",
    type: "search",
    placeholder: "Semantic query (e.g. Svelte 5 runes, transport queue)...",
    value: state.vectorQuery,
    onInput: (e) => {
      state.vectorQuery = e.target.value;
    },
    onKeydown: (e) => {
      if (e.key === "Enter") runVectorSearch();
    },
  });

  const rerankCheck = el("input", {
    type: "checkbox",
    checked: state.vectorRerank,
    onChange: (e) => {
      state.vectorRerank = e.target.checked;
    },
  });

  root.appendChild(
    el("div", { class: "toolbar" }, [
      queryInput,
      nsSelect,
      catSelect,
      el("label", { class: "check-label" }, [rerankCheck, "Rerank"]),
      el("button", {
        class: "btn btn-primary",
        disabled: state.vectorBusy,
        text: state.vectorBusy ? "Searching..." : "Search",
        onClick: runVectorSearch,
      }),
    ]),
  );

  if (state.vectorError) {
    root.appendChild(el("div", { class: "error-banner", text: state.vectorError }));
  }

  const list = el("div", { class: "results" });
  if (state.vectorMatches.length === 0) {
    list.appendChild(el("div", { class: "card muted", text: "Run a semantic query to inspect stored chunks." }));
  } else {
    for (const m of state.vectorMatches) {
      const source = m.metadata?.source || "unknown";
      const pruneKey = `${m.namespace}::${source}`;
      const isConfirming = state.confirmPruneKey === pruneKey;

      const actions = [];
      if (state.canUpdateContext) {
        actions.push(
          el("button", {
            class: "btn",
            text: "Attach to Chat",
            onClick: () =>
              attachContext(
                `[${m.namespace} | ${source}]\n${m.metadata?.content || ""}`,
              ),
          }),
        );
      }
      if (m.namespace && source !== "unknown") {
        actions.push(
          el("button", {
            class: "btn btn-danger",
            text: isConfirming ? "Confirm Prune Source?" : "Prune Source",
            onClick: () => pruneSource(m.namespace, source),
          }),
        );
      }

      const scoreText =
        m.rerank_score !== undefined
          ? `Rerank ${(m.rerank_score * 100).toFixed(1)}% / Cos ${(m.score * 100).toFixed(1)}%`
          : `${(m.score * 100).toFixed(1)}%`;

      list.appendChild(
        el("div", { class: "card" }, [
          el("div", { class: "card-head" }, [
            el("div", { class: "card-meta" }, [
              el("span", { class: "pill pill-ok", text: scoreText }),
              el("span", { class: "pill pill-muted", text: m.namespace || "—" }),
              el("span", { class: "pill pill-muted", text: m.metadata?.category || "n/a" }),
              el("strong", { text: `${source}${m.metadata?.chunk_index !== undefined ? ` #${m.metadata.chunk_index}` : ""}` }),
            ]),
            el("div", { class: "card-actions" }, actions),
          ]),
          el("pre", { class: "snippet", text: m.metadata?.content || "" }),
        ]),
      );
    }
  }
  root.appendChild(list);
}

function renderArchive(root) {
  root.replaceChildren();

  root.appendChild(
    el("div", { class: "toolbar" }, [
      el("input", {
        class: "grow",
        type: "search",
        placeholder: "Keyword filter...",
        value: state.archiveQuery,
        onInput: (e) => {
          state.archiveQuery = e.target.value;
        },
        onKeydown: (e) => {
          if (e.key === "Enter") runArchiveSearch();
        },
      }),
      el("input", {
        type: "text",
        placeholder: "task_slug",
        value: state.archiveTaskSlug,
        onInput: (e) => {
          state.archiveTaskSlug = e.target.value;
        },
      }),
      el("input", {
        type: "text",
        placeholder: "project (blank = all)",
        value: state.archiveProject,
        onInput: (e) => {
          state.archiveProject = e.target.value;
        },
      }),
      el("button", {
        class: "btn btn-primary",
        disabled: state.archiveBusy,
        text: state.archiveBusy ? "Loading..." : "Query Archive",
        onClick: runArchiveSearch,
      }),
    ]),
  );

  if (state.archiveError) {
    root.appendChild(el("div", { class: "error-banner", text: state.archiveError }));
  }

  const list = el("div", { class: "results" });
  if (state.archiveLogs.length === 0) {
    list.appendChild(el("div", { class: "card muted", text: "No archive logs found." }));
  } else {
    for (const log of state.archiveLogs) {
      const actions = [];
      if (state.canUpdateContext) {
        actions.push(
          el("button", {
            class: "btn",
            text: "Attach to Chat",
            onClick: () =>
              attachContext(
                `[${log.created_at}] ${log.task_slug} (${log.metadata?.project || "n/a"}):\n${log.content}`,
              ),
          }),
        );
      }

      list.appendChild(
        el("div", { class: "card" }, [
          el("div", { class: "card-head" }, [
            el("div", { class: "card-meta" }, [
              el("strong", { text: log.task_slug || "untitled" }),
              el("span", { class: "pill pill-muted", text: log.metadata?.project || "global" }),
              el("span", { class: "muted", text: log.created_at || "" }),
            ]),
            el("div", { class: "card-actions" }, actions),
          ]),
          el("pre", { class: "snippet", text: log.content || "" }),
        ]),
      );
    }
  }
  root.appendChild(list);
}

function render() {
  renderHealthPill();
  if (state.tab === "overview") renderOverview(document.getElementById("panel-overview"));
  else if (state.tab === "vectors") renderVectors(document.getElementById("panel-vectors"));
  else if (state.tab === "archive") renderArchive(document.getElementById("panel-archive"));
}

for (const btn of document.querySelectorAll(".tab")) {
  btn.addEventListener("click", () => setTab(btn.dataset.tab));
}

app.ontoolinput = () => {};
app.ontoolresult = (result) => {
  const sc = result?.structuredContent;
  if (!sc) return;
  if (sc.mode === "explorer") {
    state.config = sc.config || state.config;
    state.stats = sc.stats ?? state.stats;
    state.statsError = sc.statsError || null;
    state.recentLogs = sc.recentLogs || [];
    state.logsError = sc.logsError || null;
    if (state.archiveLogs.length === 0) {
      state.archiveLogs = state.recentLogs;
    }
    if (sc.tab && sc.tab !== state.tab) {
      setTab(sc.tab);
      return;
    }
  }
  render();
};
app.onhostcontextchanged = applyHostContext;

await app.connect();
applyHostContext(app.getHostContext());
state.canUpdateContext = Boolean(app.getHostCapabilities()?.updateModelContext);
render();
