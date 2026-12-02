#!/usr/bin/env node

/**
 * @file scripts/developer-database.js
 *
 * Dual-Layer Developer Database Engine & MCP v2 Server.
 * Orchestrates the Pinecone vector knowledge base and Supabase relational cold storage,
 * and serves the Database Explorer MCP App (ui://developer-database/explorer.html).
 */

import { McpServer, fromJsonSchema } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import dotenv from "dotenv";
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import url from "node:url";
import ignore from "ignore";

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

export const APP_URI = "ui://developer-database/explorer.html";
export const PINECONE_API_VERSION = "2025-04";
export const MAX_CHUNK_SIZE = 1600;
export const CHUNK_OVERLAP = 200;

/**
 * Resolves the persistent data directory from CLI flags, environment, or local fallback.
 *
 * @param {string[]} argv
 * @returns {string}
 */
export function parseDataDir(argv = []) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--data-dir=")) return arg.slice("--data-dir=".length).trim();
    if (arg === "--data-dir" && argv[i + 1]) return argv[i + 1].trim();
  }
  return process.env.DEVELOPER_DATABASE_DATA_DIR || path.resolve(__dirname, "../.data");
}

/**
 * Strips `--data-dir` flags so CLI subcommand detection does not misread them.
 *
 * @param {string[]} argv
 * @returns {string[]}
 */
export function stripDataDirFlags(argv = []) {
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--data-dir=")) continue;
    if (arg === "--data-dir") {
      i += 1;
      continue;
    }
    positional.push(arg);
  }
  return positional;
}

/**
 * Builds Supabase REST headers. Opaque `sb_*` keys are not JWTs and must only
 * be sent on `apikey`, never on `Authorization: Bearer`.
 *
 * @param {string} key
 * @param {Record<string, string>} [extraHeaders]
 * @returns {Record<string, string>}
 */
export function build_supabase_headers(key, extraHeaders = {}) {
  /** @type {Record<string, string>} */
  const headers = {
    apikey: key || "",
    "Content-Type": "application/json",
  };
  if (key && !key.startsWith("sb_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return { ...headers, ...extraHeaders };
}

/**
 * Segments file text into bounded chunks (`<= MAX_CHUNK_SIZE`) with line-aligned overlap.
 *
 * @param {string} content
 * @param {string} ext
 * @param {number} [maxChunkSize]
 * @param {number} [overlap]
 * @returns {string[]}
 */
export function chunk_content(content, ext = ".md", maxChunkSize = MAX_CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const isMarkdown = ext.toLowerCase() === ".md";
  let segments = isMarkdown
    ? content.split(/^#+\s/gm).filter((s) => s.trim().length > 20)
    : content.split(/\n(?=\/\*\*|\/\/\s[A-Z]{3,})/).filter((s) => s.trim().length > 30);

  if (segments.length === 0 && content.trim().length > 0) {
    segments = [content];
  }

  /** @type {string[]} */
  const finalSegments = [];

  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    if (trimmed.length <= maxChunkSize) {
      finalSegments.push(trimmed);
      continue;
    }

    const lines = trimmed.split("\n");
    /** @type {string[]} */
    let currentChunk = [];
    let currentLen = 0;

    for (const rawLine of lines) {
      // Slice pathological single lines (e.g. minified code) so every chunk stays <= maxChunkSize.
      const lineParts = [];
      if (rawLine.length <= maxChunkSize) {
        lineParts.push(rawLine);
      } else {
        for (let pos = 0; pos < rawLine.length; pos += maxChunkSize) {
          lineParts.push(rawLine.slice(pos, pos + maxChunkSize));
        }
      }

      for (const line of lineParts) {
        const addedLen = currentChunk.length === 0 ? line.length : line.length + 1;
        if (currentLen + addedLen > maxChunkSize && currentChunk.length > 0) {
          finalSegments.push(currentChunk.join("\n"));

          // Carry trailing lines up to `overlap` chars into the next chunk.
          /** @type {string[]} */
          const overlapLines = [];
          let overlapLen = 0;
          for (let j = currentChunk.length - 1; j >= 0; j -= 1) {
            const candidate = currentChunk[j];
            const nextLen = overlapLen === 0 ? candidate.length : overlapLen + candidate.length + 1;
            if (nextLen > overlap || nextLen + line.length + 1 > maxChunkSize) break;
            overlapLines.unshift(candidate);
            overlapLen = nextLen;
          }
          currentChunk = [...overlapLines, line];
          currentLen = currentChunk.join("\n").length;
        } else {
          currentChunk.push(line);
          currentLen += addedLen;
        }
      }
    }

    if (currentChunk.length > 0) {
      finalSegments.push(currentChunk.join("\n"));
    }
  }

  return finalSegments;
}

function loadExplorerHtml() {
  const overridePath = process.env.DEVELOPER_DATABASE_APP_HTML;
  const htmlPath = overridePath
    ? path.resolve(overridePath)
    : path.resolve(__dirname, "../dist/explorer.html");
  if (!fsSync.existsSync(htmlPath)) {
    throw new Error(
      `Database Explorer UI bundle not found at ${htmlPath}. Run 'npm run build:app' in the plugin directory.`,
    );
  }
  return fsSync.readFileSync(htmlPath, "utf8");
}

/**
 * Sovereign Developer Database Engine
 */
export class DeveloperDatabaseEngine {
  #pinecone_config = {
    index_name: "knowledge-library",
    api_key: process.env.PINECONE_API_KEY || "",
    cached_host: /** @type {string | null} */ (null),
  };

  #supabase_config = {
    url: process.env.SUPABASE_URL || "",
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "",
  };

  #data_dir = "";
  #last_supabase_keepalive_timestamp = 0;

  /**
   * @param {object} [config]
   * @param {string} [config.pineconeKey]
   * @param {string} [config.supabaseUrl]
   * @param {string} [config.supabaseKey]
   * @param {string} [config.dataDir]
   */
  constructor(config = {}) {
    if (config.pineconeKey) this.#pinecone_config.api_key = config.pineconeKey;
    if (config.supabaseUrl) this.#supabase_config.url = config.supabaseUrl;
    if (config.supabaseKey) this.#supabase_config.key = config.supabaseKey;
    this.#data_dir = config.dataDir || parseDataDir(process.argv.slice(2));
  }

  get_config_status() {
    return {
      dataDir: this.#data_dir,
      envPath: path.join(this.#data_dir, ".env"),
      hasPineconeKey: Boolean(this.#pinecone_config.api_key),
      hasSupabaseUrl: Boolean(this.#supabase_config.url),
      hasSupabaseKey: Boolean(this.#supabase_config.key),
    };
  }

  #assert_pinecone_configured() {
    if (!this.#pinecone_config.api_key) {
      throw new Error(
        `PINECONE_API_KEY is not configured. Add it to ${path.join(this.#data_dir, ".env")}.`,
      );
    }
  }

  #assert_supabase_configured() {
    if (!this.#supabase_config.url || !this.#supabase_config.key) {
      throw new Error(
        `SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured. Add them to ${path.join(this.#data_dir, ".env")}.`,
      );
    }
  }

  /**
   * Detects the active project name from path.
   *
   * @param {string} rootPath
   */
  async #detect_project(rootPath) {
    try {
      const pkgPath = path.join(rootPath, "package.json");
      const pkgContent = await fs.readFile(pkgPath, "utf-8");
      const pkg = JSON.parse(pkgContent);
      if (pkg.name) {
        return pkg.name.trim().toLowerCase();
      }
    } catch {
      // Ignore and fallback
    }
    try {
      const gitConfigPath = path.join(rootPath, ".git", "config");
      const gitConfig = await fs.readFile(gitConfigPath, "utf-8");
      const remoteMatch = gitConfig.match(/url\s*=\s*.*github\.com[:/][^/]+\/(.+?)(\.git)?$/m);
      if (remoteMatch && remoteMatch[1]) {
        return remoteMatch[1].trim().toLowerCase();
      }
    } catch {
      // Ignore and fallback
    }
    try {
      return path.basename(rootPath).trim().toLowerCase();
    } catch {
      // Ignore
    }
    return null;
  }

  /**
   * Non-blocking keepalive ping to Supabase to prevent project dormancy.
   * Throttled to at most once every 10 minutes.
   */
  async #ping_supabase_keepalive() {
    const current_timestamp = Date.now();
    const TEN_MINUTES_MS = 10 * 60 * 1000;
    if (current_timestamp - this.#last_supabase_keepalive_timestamp < TEN_MINUTES_MS) {
      return;
    }
    this.#last_supabase_keepalive_timestamp = current_timestamp;

    if (!this.#supabase_config.url || !this.#supabase_config.key) {
      return;
    }

    try {
      await this.#supabase_request("/rest/v1/development_logs?select=id&limit=1", {
        method: "GET",
      });
    } catch (error) {
      console.warn(`[DeveloperDatabase] Supabase keepalive ping failed: ${/** @type {Error} */ (error).message}`);
    }
  }

  /**
   * Formats network/DNS fetch errors with underlying cause details.
   *
   * @param {string} service
   * @param {any} err
   * @returns {Error}
   */
  #format_fetch_error(service, err) {
    const cause = err?.cause;
    const code = cause?.code ? ` ${cause.code}` : "";
    const host = cause?.hostname ? ` (${cause.hostname})` : "";
    const detail = cause?.message && !err?.message?.includes(cause.message) ? `: ${cause.message}` : "";
    const hint =
      service === "Supabase" && cause?.code === "ENOTFOUND"
        ? " — project may be paused or SUPABASE_URL is invalid"
        : "";
    return new Error(`${service} ${err?.message || "fetch failed"}${code}${host}${detail}${hint}`);
  }

  /**
   * Summarizes HTTP error bodies, collapsing HTML pages (e.g. Cloudflare 521) to their title.
   *
   * @param {string} service
   * @param {number} status
   * @param {string} rawBody
   * @returns {Error}
   */
  #format_http_error(service, status, rawBody) {
    const trimmed = (rawBody || "").trim();
    if (/^\s*<(?:!doctype|html)/i.test(trimmed)) {
      const titleMatch = trimmed.match(/<title[^>]*>([^<]+)<\/title>/i);
      const summary = titleMatch ? titleMatch[1].trim() : "HTML error response";
      return new Error(`${service} Request Failed [${status}]: ${summary}`);
    }
    const snippet = trimmed.length > 300 ? `${trimmed.slice(0, 300)}...` : trimmed;
    return new Error(`${service} Request Failed [${status}]: ${snippet}`);
  }

  /**
   * Performs a request to the Pinecone API.
   *
   * @param {string} endpoint
   * @param {object} [options]
   * @returns {Promise<any>}
   */
  async #pinecone_request(endpoint, options = {}) {
    this.#assert_pinecone_configured();
    this.#ping_supabase_keepalive().catch(() => {});

    const isAbsolute = endpoint.startsWith("http");
    const targetUrl = isAbsolute ? endpoint : `https://${await this.#get_pinecone_host()}${endpoint}`;

    const headers = {
      "Api-Key": this.#pinecone_config.api_key,
      "Content-Type": "application/json",
      "X-Pinecone-Api-Version": PINECONE_API_VERSION,
      ...options.headers,
    };

    let res;
    try {
      res = await fetch(targetUrl, { ...options, headers });
    } catch (err) {
      throw this.#format_fetch_error("Pinecone", err);
    }
    if (!res.ok) {
      throw this.#format_http_error("Pinecone", res.status, await res.text());
    }
    return res.json();
  }

  /**
   * Performs a request to the Supabase REST API.
   *
   * @param {string} endpoint
   * @param {object} [options]
   * @returns {Promise<any>}
   */
  async #supabase_request(endpoint, options = {}) {
    this.#assert_supabase_configured();
    const targetUrl = `${this.#supabase_config.url}${endpoint}`;
    const headers = build_supabase_headers(this.#supabase_config.key, options.headers || {});

    let res;
    try {
      res = await fetch(targetUrl, { ...options, headers });
    } catch (err) {
      throw this.#format_fetch_error("Supabase", err);
    }
    if (!res.ok) {
      throw this.#format_http_error("Supabase", res.status, await res.text());
    }

    if (options.headers?.Prefer?.includes("return=minimal")) {
      return { success: true };
    }
    return res.json();
  }

  async #get_pinecone_host() {
    if (this.#pinecone_config.cached_host) return this.#pinecone_config.cached_host;
    this.#assert_pinecone_configured();

    let res;
    try {
      res = await fetch("https://api.pinecone.io/indexes", {
        headers: {
          "Api-Key": this.#pinecone_config.api_key,
          "X-Pinecone-Api-Version": PINECONE_API_VERSION,
        },
      });
    } catch (err) {
      throw this.#format_fetch_error("Pinecone", err);
    }

    if (!res.ok) {
      throw new Error(`Failed to list Pinecone indexes: ${res.status} ${res.statusText}`);
    }

    const data = /** @type {any} */ (await res.json());
    const index = data.indexes?.find(
      (/** @type {any} */ i) => i.name === this.#pinecone_config.index_name,
    );

    if (!index) throw new Error(`Pinecone Index '${this.#pinecone_config.index_name}' not found`);
    this.#pinecone_config.cached_host = index.host;
    return this.#pinecone_config.cached_host;
  }

  /**
   * Queries vector namespaces semantically with optional metadata filtering and reranking.
   *
   * @param {object} params
   * @param {string} params.query
   * @param {string[] | null} [params.namespaces]
   * @param {number} [params.top_k]
   * @param {object | null} [params.filter]
   * @param {string | null} [params.project]
   * @param {boolean} [params.rerank]
   */
  async query_knowledge_base({
    query,
    namespaces = null,
    top_k = 5,
    filter = null,
    project = null,
    rerank = false,
  }) {
    const resolvedProject = project || (await this.#detect_project(process.cwd())) || "default";
    const defaultNamespaces = [resolvedProject, "global.docs"];
    const targetNamespaces = namespaces && namespaces.length > 0 ? namespaces : defaultNamespaces;

    const embed_data = await this.#pinecone_request("https://api.pinecone.io/embed", {
      method: "POST",
      body: JSON.stringify({
        model: "multilingual-e5-large",
        parameters: { input_type: "query", truncate: "END" },
        inputs: [{ text: query }],
      }),
    });

    if (!embed_data.data?.[0]) throw new Error("Embedding failed");
    const vector = embed_data.data[0].values;

    const fetchTopK = rerank ? Math.max(top_k * 3, 15) : top_k;

    const query_promises = targetNamespaces.map(async (ns) => {
      try {
        /** @type {Record<string, any>} */
        const query_body = {
          namespace: ns,
          vector,
          topK: fetchTopK,
          includeMetadata: true,
        };
        if (filter && typeof filter === "object") {
          /** @type {Record<string, any>} */
          const normalized = {};
          for (const [k, v] of Object.entries(filter)) {
            if (v && typeof v === "object") {
              normalized[k] = v;
            } else {
              normalized[k] = { $eq: v };
            }
          }
          query_body.filter = normalized;
        }

        const data = await this.#pinecone_request("/query", {
          method: "POST",
          body: JSON.stringify(query_body),
        });
        return { ns, matches: data.matches || [] };
      } catch (err) {
        const error = /** @type {Error} */ (err);
        console.warn(`Namespace ${ns} query failed: ${error.message}`);
        return { ns, matches: [] };
      }
    });

    const results = await Promise.all(query_promises);

    const merged = results
      .filter((res) => res?.matches)
      .flatMap((res) => res.matches.map((/** @type {any} */ m) => ({ ...m, namespace: res.ns })))
      .sort((a, b) => b.score - a.score);

    if (rerank && merged.length > 1) {
      const candidates = merged.slice(0, 50);
      try {
        const rerankData = await this.#pinecone_request("https://api.pinecone.io/rerank", {
          method: "POST",
          body: JSON.stringify({
            model: "bge-reranker-v2-m3",
            query,
            top_n: top_k,
            return_documents: false,
            parameters: { truncate: "END" },
            documents: candidates.map((m, idx) => ({
              id: String(idx),
              text: m.metadata?.content || "",
            })),
          }),
        });
        if (Array.isArray(rerankData?.data) && rerankData.data.length > 0) {
          return rerankData.data
            .map((/** @type {any} */ item) => {
              const idx = Number(item.index);
              const base = candidates[idx];
              if (!base) return null;
              return { ...base, rerank_score: item.score };
            })
            .filter(Boolean);
        }
      } catch (err) {
        console.warn(`Pinecone rerank fallback to cosine scores: ${/** @type {Error} */ (err).message}`);
      }
    }

    return merged.slice(0, top_k * 2);
  }

  /**
   * Filters ignored paths and enforces secret quarantine.
   *
   * @param {string} relPath
   * @param {any} gitignoreFilter
   * @returns {boolean}
   */
  #should_ignore(relPath, gitignoreFilter) {
    const normalized = relPath.replace(/\\/g, "/");
    const base = path.posix.basename(normalized);
    if (
      base === ".env" ||
      base.startsWith(".env.") ||
      /\.(pem|key|p12|pfx)$/i.test(base) ||
      base.startsWith("id_rsa")
    ) {
      return true;
    }
    return (
      gitignoreFilter.ignores(normalized) ||
      normalized.includes(".git/") ||
      normalized.includes("node_modules/")
    );
  }

  /**
   * Ingests files/directories into the vector database.
   *
   * @param {object} params
   * @param {string[]} params.paths
   * @param {string | null} [params.namespace]
   * @param {string} [params.root]
   * @param {string | null} [params.project]
   */
  async write_knowledge_base({ paths, namespace = null, root = process.cwd(), project = null }) {
    const resolvedProject = project || (await this.#detect_project(root)) || "default";
    const targetNamespace = namespace || resolvedProject;

    const gitignore_filter = ignore();
    try {
      const git_content = await fs.readFile(path.join(root, ".gitignore"), "utf-8");
      gitignore_filter.add(git_content);
    } catch {
      /* No .gitignore found */
    }

    /** @type {string[]} */
    const files = [];
    const walk = async (/** @type {string} */ dir) => {
      const items = await fs.readdir(dir);
      for (const item of items) {
        const full_path = path.join(dir, item);
        const rel_path = path.relative(root, full_path);

        if (this.#should_ignore(rel_path, gitignore_filter)) continue;
        if (/\.(test|spec)\.(js|ts)$/i.test(item)) continue;

        const stat = await fs.stat(full_path);
        if (stat.isDirectory()) {
          await walk(full_path);
        } else if (/\.(md|txt|json|js|ts|svelte)$/i.test(item)) {
          files.push(full_path);
        }
      }
    };

    for (const p of paths) {
      const abs = path.resolve(root, p.trim());
      try {
        const rel_path = path.relative(root, abs);
        if (rel_path && this.#should_ignore(rel_path, gitignore_filter)) continue;
        const stat = await fs.stat(abs);
        if (stat.isDirectory()) await walk(abs);
        else files.push(abs);
      } catch {
        console.warn(`Skipping invalid path: ${p}`);
      }
    }

    console.error(`Processing ${files.length} files for namespace: ${targetNamespace}`);

    /** @type {any[]} */
    const all_chunks = [];
    for (const file of files) {
      const content = await fs.readFile(file, "utf-8");
      const rel_path = path.relative(root, file).replace(/\\/g, "/");
      const category = /\.md$/i.test(file) ? "docs" : "src";

      let delete_attempts = 0;
      while (delete_attempts < 3) {
        try {
          await this.#pinecone_request("/vectors/delete", {
            method: "POST",
            body: JSON.stringify({ namespace: targetNamespace, filter: { source: { $eq: rel_path } } }),
          });
          await new Promise((resolve) => setTimeout(resolve, 220));
          break;
        } catch (err) {
          const error = /** @type {Error} */ (err);
          if (error.message.includes("Namespace not found")) break;
          if (error.message.includes("429") && delete_attempts < 2) {
            delete_attempts += 1;
            await new Promise((resolve) => setTimeout(resolve, 1000 * delete_attempts));
            continue;
          }
          throw err;
        }
      }

      const segments = chunk_content(content, path.extname(file));
      segments.forEach((seg, i) => {
        const id = crypto
          .createHash("sha256")
          .update(targetNamespace + rel_path + i)
          .digest("hex");
        all_chunks.push({
          id,
          metadata: {
            content: seg.trim(),
            source: rel_path,
            category,
            chunk_index: i,
            indexed_at: new Date().toISOString(),
          },
        });
      });
    }

    const BATCH_SIZE = 25;
    for (let i = 0; i < all_chunks.length; i += BATCH_SIZE) {
      const batch = all_chunks.slice(i, i + BATCH_SIZE);
      const texts = batch.map((c) => c.metadata.content);

      let embed_data = null;
      let attempts = 0;
      while (attempts < 5) {
        try {
          embed_data = await this.#pinecone_request("https://api.pinecone.io/embed", {
            method: "POST",
            body: JSON.stringify({
              model: "multilingual-e5-large",
              parameters: { input_type: "passage", truncate: "END" },
              inputs: texts.map((t) => ({ text: t })),
            }),
          });
          break;
        } catch (err) {
          const error = /** @type {Error} */ (err);
          if (error.message.includes("429") && attempts < 4) {
            attempts += 1;
            const backoffSec = Math.pow(2, attempts) * 5;
            process.stderr.write(`\nTPM limit hit. Backing off for ${backoffSec}s (attempt ${attempts}/4)...\n`);
            await new Promise((r) => setTimeout(r, backoffSec * 1000));
            continue;
          }
          throw err;
        }
      }

      if (!embed_data?.data) throw new Error(`Embedding failed: ${JSON.stringify(embed_data)}`);

      const vectors = batch.map((record, idx) => ({
        id: record.id,
        values: embed_data.data[idx].values,
        metadata: record.metadata,
      }));

      await this.#pinecone_request("/vectors/upsert", {
        method: "POST",
        body: JSON.stringify({ namespace: targetNamespace, vectors }),
      });

      process.stderr.write(
        `\rUploaded chunk ${Math.min(i + BATCH_SIZE, all_chunks.length)}/${all_chunks.length}`,
      );
      await new Promise((r) => setTimeout(r, 600));
    }
    if (all_chunks.length > 0) process.stderr.write("\n");

    return {
      namespace: targetNamespace,
      filesProcessed: files.length,
      chunksUploaded: all_chunks.length,
    };
  }

  async describe_index_stats() {
    return this.#pinecone_request("/describe_index_stats", { method: "POST", body: "{}" });
  }

  /**
   * Deletes vectors from a namespace.
   *
   * @param {object} params
   * @param {string} params.namespace
   * @param {string | null} [params.source]
   * @param {object | null} [params.filter]
   * @param {boolean} [params.deleteAll]
   */
  async delete_knowledge_base({ namespace, source = null, filter = null, deleteAll = false }) {
    if (!namespace) {
      throw new Error("Target namespace is required for deletion.");
    }

    /** @type {Record<string, any>} */
    const body = { namespace };
    if (deleteAll) {
      body.deleteAll = true;
    } else if (source) {
      body.filter = { source: { $eq: source } };
    } else if (filter && typeof filter === "object") {
      body.filter = filter;
    } else {
      throw new Error("Must specify 'source', 'filter', or 'deleteAll: true'.");
    }

    return this.#pinecone_request("/vectors/delete", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  /**
   * Archives a development trace/log into Supabase Relational Cold Storage.
   *
   * @param {object} params
   * @param {string} params.session_id
   * @param {string} params.task_slug
   * @param {string} params.content
   * @param {object} [params.metadata]
   * @param {string | null} [params.project]
   */
  async archive_log({ session_id, task_slug, content, metadata = {}, project = null }) {
    const resolvedProject = project || (await this.#detect_project(process.cwd()));
    const finalMetadata = { ...metadata };
    if (resolvedProject) {
      finalMetadata.project = resolvedProject;
    }

    return this.#supabase_request("/rest/v1/development_logs", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        session_id,
        task_slug,
        content,
        metadata: finalMetadata,
        created_at: new Date().toISOString(),
      }),
    });
  }

  /**
   * Queries relational development logs with explicit projections and optional keyword search.
   *
   * @param {object} [params]
   * @param {string | null} [params.task_slug]
   * @param {string | null} [params.query]
   * @param {number} [params.limit]
   * @param {string | null} [params.project]
   */
  async query_logs({ task_slug = null, query = null, limit = 10, project = null } = {}) {
    const clampedLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const resolvedProject = project === "" ? null : project || (await this.#detect_project(process.cwd()));
    let endpoint = `/rest/v1/development_logs?select=id,created_at,session_id,task_slug,content,metadata&order=created_at.desc&limit=${clampedLimit}`;

    const params = [];
    if (task_slug) params.push(`task_slug=eq.${encodeURIComponent(task_slug)}`);
    if (resolvedProject) params.push(`metadata->>project=eq.${encodeURIComponent(resolvedProject)}`);
    if (query && typeof query === "string" && query.trim()) {
      const safe = query.trim().replace(/[(),*]/g, " ").trim();
      if (safe) {
        const encoded = encodeURIComponent(safe);
        params.push(`or=(content.ilike.*${encoded}*,task_slug.ilike.*${encoded}*)`);
      }
    }
    if (params.length > 0) {
      endpoint += `&${params.join("&")}`;
    }
    return this.#supabase_request(endpoint, { method: "GET" });
  }

  /**
   * Builds and returns the MCP v2 server instance.
   */
  create_mcp_server() {
    const server = new McpServer(
      { name: "developer-database", version: "3.0.0" },
      { capabilities: { tools: {}, resources: {} } },
    );

    server.registerResource(
      "developer-database-explorer-ui",
      APP_URI,
      {
        title: "Database Explorer",
        description: "Interactive explorer for the Pinecone vector index and Supabase cold storage.",
        mimeType: "text/html;profile=mcp-app",
        _meta: { ui: { prefersBorder: false } },
      },
      async () => ({
        contents: [
          {
            uri: APP_URI,
            mimeType: "text/html;profile=mcp-app",
            text: loadExplorerHtml(),
          },
        ],
      }),
    );

    server.registerTool(
      "explorer",
      {
        title: "Database Explorer",
        description:
          "Open the interactive Database Explorer UI for Pinecone namespaces, semantic search/pruning, and Supabase archive browsing.",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            tab: {
              type: "string",
              enum: ["overview", "vectors", "archive"],
              description: "Initial tab to display (defaults to overview).",
            },
          },
        }),
        _meta: {
          ui: { resourceUri: APP_URI },
          "com.google.antigravity/ui": {
            entrypoints: [
              { type: "aux_pane", title: "Database Explorer" },
              { type: "global", title: "Database Explorer" },
            ],
          },
        },
      },
      async (args) => {
        const tab = args?.tab || "overview";
        let stats = null;
        let statsError = null;
        let recentLogs = [];
        let logsError = null;

        try {
          stats = await this.describe_index_stats();
        } catch (err) {
          statsError = /** @type {Error} */ (err).message;
        }

        try {
          recentLogs = await this.query_logs({ limit: 15, project: "" });
        } catch (err) {
          logsError = /** @type {Error} */ (err).message;
        }

        const payload = {
          mode: "explorer",
          tab,
          config: this.get_config_status(),
          stats,
          statsError,
          recentLogs,
          logsError,
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                ok: true,
                tab,
                totalVectorCount: stats?.totalVectorCount ?? null,
                recentLogCount: Array.isArray(recentLogs) ? recentLogs.length : 0,
                statsError,
                logsError,
              }),
            },
          ],
          structuredContent: payload,
        };
      },
    );

    server.registerTool(
      "search",
      {
        title: "Search Vector Index",
        description: "Search the Pinecone vector index semantically with optional metadata filtering and reranking.",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            query: { type: "string", description: "Semantic search query string." },
            top_k: { type: "integer", description: "Number of top matches to return (default: 5)." },
            namespaces: {
              type: "array",
              items: { type: "string" },
              description: "Optional list of namespaces to query (defaults to active project + global.docs).",
            },
            filter: {
              type: "object",
              description: "Optional MongoDB-style metadata filter (e.g. { category: { $eq: 'docs' } }).",
            },
            project: { type: "string", description: "Optional project namespace override." },
            rerank: {
              type: "boolean",
              description: "Set true to rerank candidates with Pinecone bge-reranker-v2-m3.",
            },
          },
          required: ["query"],
        }),
        _meta: { ui: { visibility: ["model", "app"] } },
      },
      async (args) => {
        const matches = await this.query_knowledge_base(/** @type {any} */ (args));
        const text = matches
          .map((/** @type {any} */ m) => {
            const scoreLabel =
              m.rerank_score !== undefined
                ? `Rerank: ${(m.rerank_score * 100).toFixed(1)}% | Cosine: ${(m.score * 100).toFixed(1)}%`
                : `Score: ${(m.score * 100).toFixed(1)}%`;
            return `### [${scoreLabel} | Namespace: ${m.namespace} | Category: ${m.metadata?.category || "n/a"} | Source: ${m.metadata?.source}${m.metadata?.chunk_index !== undefined ? ` (chunk ${m.metadata.chunk_index})` : ""}]\n\n${m.metadata?.content || ""}`;
          })
          .join("\n\n---\n\n");

        return {
          content: [{ type: "text", text: text || "No documentation found." }],
          structuredContent: {
            query: args?.query || "",
            reranked: Boolean(args?.rerank),
            matches,
          },
        };
      },
    );

    server.registerTool(
      "ingest",
      {
        title: "Ingest Vector Index",
        description: "Ingest local files or directories recursively into the Pinecone vector index.",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            paths: { type: "array", items: { type: "string" }, description: "Array of paths to index." },
            namespace: { type: "string", description: "Optional target namespace (defaults to active project)." },
            root: { type: "string", description: "Optional workspace root directory (defaults to process.cwd())." },
            project: { type: "string", description: "Optional project identifier." },
          },
          required: ["paths"],
        }),
        _meta: { ui: { visibility: ["model", "app"] } },
      },
      async (args) => {
        const summary = await this.write_knowledge_base(/** @type {any} */ (args));
        return {
          content: [
            {
              type: "text",
              text: `Vector index updated (${summary.filesProcessed} files, ${summary.chunksUploaded} chunks in '${summary.namespace}').`,
            },
          ],
          structuredContent: summary,
        };
      },
    );

    server.registerTool(
      "status",
      {
        title: "Database Status",
        description: "Inspect Pinecone index stats, namespaces, dimensions, and local configuration status.",
        inputSchema: fromJsonSchema({ type: "object", properties: {} }),
        _meta: { ui: { visibility: ["model", "app"] } },
      },
      async () => {
        const stats = await this.describe_index_stats();
        const config = this.get_config_status();
        return {
          content: [{ type: "text", text: JSON.stringify(stats, null, 2) }],
          structuredContent: { stats, config },
        };
      },
    );

    server.registerTool(
      "prune",
      {
        title: "Prune Vector Index",
        description: "Delete vectors from a Pinecone namespace by file source, metadata filter, or entire namespace.",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            namespace: { type: "string", description: "Target namespace to prune from." },
            source: { type: "string", description: "Optional specific file source path to prune." },
            filter: { type: "object", description: "Optional MongoDB-style metadata filter." },
            deleteAll: { type: "boolean", description: "Set true to wipe the entire namespace." },
          },
          required: ["namespace"],
        }),
        _meta: { ui: { visibility: ["model", "app"] } },
      },
      async (args) => {
        await this.delete_knowledge_base(/** @type {any} */ (args));
        return {
          content: [{ type: "text", text: "Vector(s) pruned." }],
          structuredContent: {
            ok: true,
            namespace: args?.namespace,
            source: args?.source || null,
            deleteAll: Boolean(args?.deleteAll),
          },
        };
      },
    );

    server.registerTool(
      "archive",
      {
        title: "Archive Mission Log",
        description: "Record completed mission summary or retrospective into Supabase cold storage.",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            session_id: { type: "string" },
            task_slug: { type: "string" },
            content: { type: "string" },
            metadata: { type: "object" },
            project: { type: "string", description: "Optional project identifier." },
          },
          required: ["session_id", "task_slug", "content"],
        }),
        _meta: { ui: { visibility: ["model", "app"] } },
      },
      async (args) => {
        await this.archive_log(/** @type {any} */ (args));
        return {
          content: [{ type: "text", text: "Mission archived." }],
          structuredContent: {
            ok: true,
            session_id: args?.session_id,
            task_slug: args?.task_slug,
          },
        };
      },
    );

    server.registerTool(
      "search_archive",
      {
        title: "Search Cold Storage",
        description: "Search and retrieve historical mission logs from Supabase cold storage.",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            query: { type: "string", description: "Optional keyword substring filter across content and task_slug." },
            task_slug: { type: "string" },
            limit: { type: "number" },
            project: { type: "string", description: "Optional project identifier (pass empty string for all)." },
          },
        }),
        _meta: { ui: { visibility: ["model", "app"] } },
      },
      async (args) => {
        const logs = /** @type {any[]} */ (await this.query_logs(/** @type {any} */ (args)));
        const text = logs
          .map((l) => `[${l.created_at}] ${l.task_slug}: ${l.content}`)
          .join("\n---\n");
        return {
          content: [{ type: "text", text: text || "No logs found." }],
          structuredContent: { logs },
        };
      },
    );

    return server;
  }

  /**
   * Standalone CLI & MCP Entry Point
   *
   * @param {string[]} rawArgs
   */
  static async bootstrap(rawArgs) {
    const dataDir = parseDataDir(rawArgs);
    dotenv.config({ path: path.join(dataDir, ".env"), quiet: true });

    const positional = stripDataDirFlags(rawArgs);
    const engine = new DeveloperDatabaseEngine({ dataDir });

    if (positional.length === 0) {
      await serveStdio(() => engine.create_mcp_server(), {
        legacy: "reject",
        onerror: (e) => {
          console.error("[developer-database] serveStdio error:", (e && e.message) || e);
        },
      });
      return;
    }

    const command = positional[0];
    switch (command) {
      case "status": {
        console.log(JSON.stringify(await engine.describe_index_stats(), null, 2));
        break;
      }
      case "select": {
        const query = positional[1] || "";
        const results = await engine.query_knowledge_base({ query });
        console.log(JSON.stringify(results, null, 2));
        break;
      }
      case "archive": {
        const content = await fs.readFile(positional[1], "utf-8");
        await engine.archive_log({
          session_id: "manual-cli-archive",
          task_slug: "historical-cleanup",
          content,
        });
        break;
      }
      default:
        console.error(`Unknown command: ${command}`);
        process.exit(1);
    }
  }
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  DeveloperDatabaseEngine.bootstrap(process.argv.slice(2)).catch((err) => {
    console.error("Fatal Error:", err);
    process.exit(1);
  });
}
