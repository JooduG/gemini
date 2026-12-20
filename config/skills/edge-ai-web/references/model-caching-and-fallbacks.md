# Model Caching, WebGPU Negotiation & Fallback Patterns

Operational patterns for loading 80–400 MB browser ML models safely without freezing the UI, crashing low-VRAM GPUs, or breaking offline/visitor sessions.

## 1. Tiered Capability Probing (Run Before Downloading Weights)

Never download a `.litertlm` bundle until you confirm the browser can actually run it.

```ts
export interface RuntimeCapabilities {
  has_webgpu: boolean;
  max_buffer_size: number;
  max_storage_binding: number;
  has_sab: boolean;
  has_opfs: boolean;
}

export async function probe_ml_capabilities(): Promise<RuntimeCapabilities> {
  let has_webgpu = false;
  let max_buffer_size = 0;
  let max_storage_binding = 0;

  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (gpu) {
    try {
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        has_webgpu = true;
        max_buffer_size = adapter.limits.maxBufferSize;
        max_storage_binding = adapter.limits.maxStorageBufferBindingSize;
      }
    } catch {
      has_webgpu = false;
    }
  }

  let has_opfs = false;
  try {
    has_opfs = typeof navigator.storage?.getDirectory === "function";
    if (has_opfs) await navigator.storage.getDirectory();
  } catch {
    has_opfs = false;
  }

  return {
    has_webgpu,
    max_buffer_size,
    max_storage_binding,
    has_sab: typeof SharedArrayBuffer !== "undefined" && self.crossOriginIsolated === true,
    has_opfs,
  };
}
```

### Requesting Larger WebGPU Limits Safely

Default `requestDevice()` caps buffers at 256 MiB / 128 MiB even on 2 GiB adapters. When creating a custom `GPUDevice` (e.g., for `UniversalEmbedder` or custom WebGPU runtimes), clamp `requiredLimits` to `adapter.limits`:

```ts
export async function request_clamped_device(
  target_buffer_bytes = 512 * 1024 * 1024,
  target_storage_bytes = 256 * 1024 * 1024
): Promise<GPUDevice null |> {
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  const adapter = await gpu?.requestAdapter();
  if (!adapter) return null;

  return adapter.requestDevice({
    requiredLimits: {
      maxBufferSize: Math.min(target_buffer_bytes, adapter.limits.maxBufferSize),
      maxStorageBufferBindingSize: Math.min(
        target_storage_bytes,
        adapter.limits.maxStorageBufferBindingSize
      ),
    },
  });
}
```

## 2. OPFS Weight Cache (Recoverable by Design)

Store large binary weights in **OPFS** rather than Dexie/IndexedDB to avoid structured-clone RAM spikes. Because visitor browsers may evict OPFS under storage pressure, always treat the cache as recoverable and validate byte length (or a small sidecar manifest) before using a cached file.

* **Self-healing invariants:** Always sweep orphaned `${cache_filename}.tmp` on startup, pin exact `expected_bytes` for cache-hit and post-download validation, and evict the cached OPFS entry if `Engine.create()` / `EmbeddingEngine.create()` throws so the next boot self-heals.

```ts
export async function fetch_or_load_opfs_model(
  cache_filename: string,
  model_url: string,
  expected_bytes?: number,
  on_progress?: (loaded: number, total: number) => void
): Promise<File> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle("ml-models", { create: true });

  // 1. Check existing cache entry
  try {
    const existing_handle = await dir.getFileHandle(cache_filename);
    const existing_file = await existing_handle.getFile();
    if (
      existing_file.size > 0 &&
      (!expected_bytes || existing_file.size === expected_bytes)
    ) {
      return existing_file;
    }
  } catch {
    // Cache miss; proceed to download
  }

  // 2. Stream download into a temporary file, then replace atomically
  const res = await fetch(model_url);
  if (!res.ok || !res.body) {
    throw new Error(`Model fetch failed (${res.status}) for ${model_url}`);
  }

  const total = Number(res.headers.get("content-length") ?? expected_bytes ?? 0);
  const tmp_name = `${cache_filename}.tmp`;
  const tmp_handle = await dir.getFileHandle(tmp_name, { create: true });
  const writable = await tmp_handle.createWritable();

  const reader = res.body.getReader();
  let loaded = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      await writable.write(value);
      loaded += value.byteLength;
      on_progress?.(loaded, total);
    }
    await writable.close();
  } catch (err) {
    await writable.abort();
    await dir.removeEntry(tmp_name).catch(() => {});
    throw err;
  }

  // Move tmp -> final (fallback copy if move() is unavailable)
  const tmp_file = await tmp_handle.getFile();
  if ("move" in tmp_handle && typeof (tmp_handle as any).move === "function") {
    await (tmp_handle as any).move(dir, cache_filename);
  } else {
    const final_handle = await dir.getFileHandle(cache_filename, { create: true });
    const final_writable = await final_handle.createWritable();
    await tmp_file.stream().pipeTo(final_writable);
    await dir.removeEntry(tmp_name).catch(() => {});
  }

  const final_handle = await dir.getFileHandle(cache_filename);
  return final_handle.getFile();
}
```

* **Passing OPFS files to SDKs:**
  * `@litert-lm/core`: Pass the `File` directly as `model: file` (streams without duplicating the whole buffer in JS heap).
  * `@mediapipe/tasks-*`: Pass `new Uint8Array(await file.arrayBuffer())` to `baseOptions.modelAssetBuffer` (or pass a `URL.createObjectURL(file)` to `modelAssetPath` and revoke it after initialization).

## 3. Same-Origin Blob-URL Worker Shim

Required inside cross-origin iframes (such as Perchance) where `new Worker("https://...")` throws `SecurityError`.

```ts
export function create_blob_module_worker(worker_source: string): Worker {
  const blob = new Blob([worker_source], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url, { type: "module" });
  // Revoke after the worker starts (or on first ready message)
  worker.addEventListener("message", () => URL.revokeObjectURL(url), { once: true });
  return worker;
}
```

**Smoke-test caveat:** If an imported library internally spawns sub-workers using a remote CDN URL, it will still hit SOP inside Perchance. Test the exact library inside the live iframe before relying on worker offloading, or configure its WASM/worker path to use inline/same-origin shims.

## 4. Graceful Degradation Checklist

* **Tier 1 (WebGPU + sufficient buffer limits):** Load `.litertlm` (EmbeddingGemma 2 / Gemma 4 / Kokoro) lazily from OPFS; show a non-blocking progress bar.
* **Tier 2 (No WebGPU or Safari/WebKit):** Fall back to CPU/WASM `.task`/`.tflite` (Laya for `DecisionMaker`, Phonon for TTS, or a 2–32 MB ONNX/Model2Vec embedder in a multi-threaded Blob worker).
* **Tier 3 (Low RAM / mobile / download offline or failed):** Skip local ML cleanly—fall back to lexical BM25 search and existing LLM prompt rounds with zero user-facing errors.
* **Wake Lock (optional):** During initial 150+ MB downloads on desktop/mobile, `navigator.wakeLock?.request("screen")` (allowed in Perchance's iframe) helps prevent mid-download sleep interruptions; release immediately in a `finally` block.
* **Explicit teardown:** Always call `.close()` (MediaPipe) or `await engine.delete()` (`@litert-lm/core`) when switching models or unmounting, and release object URLs to avoid GPU OOM crashes.
