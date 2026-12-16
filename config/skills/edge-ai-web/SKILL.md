---
name: edge-ai-web
description: "Implements on-device browser ML using Google AI Edge Web SDKs (@mediapipe/tasks-decision, @mediapipe/tasks-retrieval, @mediapipe/tasks-text, @mediapipe/tasks-audio, @mediapipe/tasks-vision, and @litert-lm/core) with WebGPU, OPFS weight caching, and multi-threaded Blob-URL WASM fallbacks. Use when adding client-side structured decisions, semantic embeddings, local RAG/memory recall, browser TTS/ASR, lightweight text/vision tasks, or in-browser LiteRT-LM inference—especially inside cross-origin sandboxed web apps such as Perchance iframes. Do NOT use for Chrome Built-in AI extension experiments, native mobile/Flutter/Swift/Kotlin targets, or deprecated @mediapipe/tasks-genai."
---

# Edge AI for Web (MediaPipe Tasks + LiteRT-LM Web)

Use this skill to design, implement, and debug client-side ML features in standard web apps (TypeScript/JavaScript, Svelte/Vite, and sandboxed iframes like Perchance) using Google's Web SDKs.

## Hard Rules

1. **Never use `@mediapipe/tasks-genai` for new Web code.** It is in maintenance-only mode. Use `@litert-lm/core` for in-browser LLM generation and standalone `.litertlm` embeddings.
2. **Keep dev extensions separate from user features.** User-facing web features must rely only on imported/lazy-loaded JS libraries and browser-standard APIs—never on a local Chrome extension or Chrome's host-gated Built-in AI APIs inside sandboxed iframes.
3. **Never block initial app boot on ML weights.** Large `.litertlm` / `.task` bundles (88–600+ MB) must load lazily in the background or on opt-in, with a functional fallback while downloading or on unsupported hardware.
4. **Check WebGPU before loading `.litertlm` bundles.** On Web, `.litertlm` models with external weights (EmbeddingGemma 2, Gemma 4) require WebGPU (`delegate: "GPU"`). Do not pass `delegate: "CPU"` for those bundles on Web.
5. **Pin versions and revisions.** Never ship `@latest` or floating `main` URLs in production; pin exact npm package versions and Hugging Face commit SHAs for both `/wasm` assets and model files.
6. **Pull ground-truth docs via `.md.txt`.** Every Google AI Edge / MediaPipe documentation page serves clean Markdown when `.md.txt` is appended to its URL (e.g., `https://developers.google.com/edge/mediapipe/solutions/agents.md.txt`). Verify task options against `google-ai-edge/mediapipe-samples-web` (`src/tasks/<task>.ts`) before finalizing code.

## Task & Package Selection Matrix

Pick the narrowest package that fits the job. Do not run a generative LLM when a single-pass decision or embedding model suffices.

| Need | Primary Web Package | Default Model / Runtime | Notes & Alternatives |
| :--- | :--- | :--- | :--- |
| **Deterministic routing, yes/no checks, rubric grading, schema enums** | `@mediapipe/tasks-decision` (`DecisionMaker`) | `embeddinggemma-2-text-270m.litertlm` (~163 MB, WebGPU) | Single forward pass; returns calibrated probabilities, `predictionSet`, `expectedScore`, and supports fitted `.head` classifiers. CPU/WASM fallback: `laya_s256.task` / `laya_s512.task`. |
| **Multimodal embeddings + local RAG / memory retrieval** | `@mediapipe/tasks-retrieval` (`UniversalEmbedder`, `SemanticRetriever`) | `embeddinggemma-2-text-270m.litertlm` (text) or `440m` (text+vision, ~376 MB) | `UniversalEmbedder.getProvider()` can be shared with `SemanticRetriever` or `DecisionMaker` to avoid duplicate RAM. For ultra-small CPU-only recall (2–32 MB), prefer a Blob-worker static embedder (e.g., Model2Vec / ONNX) instead. |
| **Standalone `.litertlm` LLM generation or raw embeddings** | `@litert-lm/core` (`Engine`, `EmbeddingEngine`) | Gemma 4 E2B/E4B or EmbeddingGemma 2 (`hf://` or URL/Blob/Stream) | Supports streaming, `cancel()`, thinking mode, and `Blob`/`File`/`ReadableStream` loading (pairs cleanly with OPFS). Published Web WASM build is single-threaded—effectively WebGPU-only for acceptable latency. |
| **Lightweight CPU text tasks** | `@mediapipe/tasks-text` (`TextClassifier`, `LanguageDetector`, `TextEmbedder`) | `.tflite` models (`bert_classifier.tflite`, `language_detector.tflite`, `universal_sentence_encoder.tflite`) | Fast on CPU without WebGPU. **`TextProofreader` and `TextSummarizer` are not available on Web.** |
| **Offline browser TTS / ASR / sound events** | `@mediapipe/tasks-audio` (`TextToSpeech`, `AudioTranscriber`, `AudioClassifier`) | TTS: `kokoro_int8_gpu_fp16.litertlm` (GPU vocoder) or `phonon_int8.litertlm` (~88 MB, CPU). ASR: `parakeet_tdt_0.6b_v3_5s_i8_stateful.litertlm` (~590–615 MB). | TTS streams 24 kHz mono PCM clause-by-clause; ASR requires 16 kHz mono `Float32Array`. |
| **Vision (camera, images, masks)** | `@mediapipe/tasks-vision` | `.task` / `.tflite` vision models | Use `runningMode: "IMAGE"` for stills or `"VIDEO"` with `requestAnimationFrame` + `performance.now()` (no `LIVE_STREAM` mode on Web). |
| **Nuanced in-character dialogue tagging (sarcasm, multi-turn lore)** | **Existing generative LLM turn** (not a small classifier) | Structured tags emitted alongside existing remote/local LLM output | Avoid small 256–512 token classifiers when classification depends heavily on irony or multi-turn story context. |

## Hard Browser Compatibility Limits

Verify these before proposing a Web architecture:

* **WebGPU gate:** Always test `navigator.gpu` and `await navigator.gpu.requestAdapter()` before creating a WebGPU task. Never assume an adapter exists.
* **WebKit / Safari:** Retrieval (`@mediapipe/tasks-retrieval`) is not supported in WebKit (Safari and iOS browsers), and `DecisionMaker` is restricted to Laya models there.
* **GLiNER2.5-Decide:** Not supported in any web browser.
* **MediaPipe telemetry:** MediaPipe Tasks packages send runtime performance/utilization metrics (not user input text) to Google. Note informed-consent requirements when integrating MediaPipe, or prefer `@litert-lm/core` / ONNX when strict zero-telemetry is required.

## Implementation Workflow

1. **Confirm the runtime environment.** If targeting Perchance or any cross-origin iframe, load the `perchance-platform` skill (`references/iframe-constraints.md`) first.
2. **Select the task and fallback tier.** Use the selection matrix above. Define what happens when WebGPU is missing, adapter limits are low, or weights are still downloading.
3. **Check exact Web API signatures.** Read `references/web-api-cheatsheet.md` for verified package imports, `FilesetResolver` methods, and model filenames.
4. **Implement OPFS caching & worker isolation.** Read `references/model-caching-and-fallbacks.md` before writing model loaders, `requestDevice()` calls, or Blob-URL worker wrappers.
5. **Manage lifecycle explicitly.** Instantiate each task once, call `prewarm()` on `DecisionMaker` schemas upfront, reuse across calls, and release GPU/WASM memory via `.close()` (MediaPipe) or `await engine.delete()` (`@litert-lm/core`) on teardown.
6. **Verify live in the target origin.** Test inside the actual deployed/sandboxed frame (not just `localhost`) to catch Same-Origin Policy worker errors, `requiredLimits` caps, or OPFS quota issues.

## Reference Routing

Load only the reference file(s) needed for the active task:

* **[references/web-api-cheatsheet.md](./references/web-api-cheatsheet.md)** — Load when writing imports, `FilesetResolver` setup, `DecisionMaker` / `UniversalEmbedder` / `SemanticRetriever` / `TextToSpeech` / `@litert-lm/core` code, or selecting exact model filenames.
* **[references/model-caching-and-fallbacks.md](./references/model-caching-and-fallbacks.md)** — Load when implementing OPFS weight caching, WebGPU `requiredLimits` negotiation, Blob-URL worker shims, progress UI, or graceful CPU/no-ML degradation.
* **Cross-skill (`perchance-platform`)** — Load `perchance-platform` (`iframe-constraints.md`) whenever building or debugging code destined for a Perchance generator iframe (`*.perchance.org`).
