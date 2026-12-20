# Web API Cheat Sheet (MediaPipe Tasks + LiteRT-LM)

Canonical reference for Web (TypeScript/JavaScript) packages, CDN ESM URLs, `FilesetResolver` entry points, and verified call shapes. Always pin exact package versions in production rather than `@latest`.

## Packages, CDN ESM Bundles & `FilesetResolver`

| Domain | npm Package | Direct CDN ESM Entry (jsDelivr) | `FilesetResolver` Method |
| :--- | :--- | :--- | :--- |
| Decision | `@mediapipe/tasks-decision` | `.../npm/@mediapipe/tasks-decision@<ver>/decision_bundle.mjs` | `FilesetResolver.forDecisionTasks(wasmBaseUrl)` |
| Retrieval | `@mediapipe/tasks-retrieval` | `.../npm/@mediapipe/tasks-retrieval@<ver>/retrieval_bundle.mjs` | `FilesetResolver.forRetrievalTasks(wasmBaseUrl)` |
| Audio | `@mediapipe/tasks-audio` | `.../npm/@mediapipe/tasks-audio@<ver>/audio_bundle.mjs` | `FilesetResolver.forAudioTasks(wasmBaseUrl)` |
| Text | `@mediapipe/tasks-text` | `.../npm/@mediapipe/tasks-text@<ver>/text_bundle.mjs` | `FilesetResolver.forTextTasks(wasmBaseUrl)` |
| Vision | `@mediapipe/tasks-vision` | `.../npm/@mediapipe/tasks-vision@<ver>/vision_bundle.mjs` | `FilesetResolver.forVisionTasks(wasmBaseUrl)` |
| LiteRT-LM | `@litert-lm/core` | `.../npm/@litert-lm/core@<ver>/+esm` | `loadLiteRtLm(wasmDirUrl)` (optional override) |

`wasmBaseUrl` points to the `/wasm` directory of the matching package version (e.g., `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-decision@1.4.0/wasm`). Do not rename MediaPipe WASM files unless manually constructing a `WasmFileset`.

---

## 1. `@mediapipe/tasks-decision` (`DecisionMaker`)

* **Models:**
  * WebGPU (`.litertlm`, GPU-only on Web): `embeddinggemma-2-text-270m.litertlm` (~163 MB), `embeddinggemma-2-text-vision-440m.litertlm` (~376 MB), `embeddinggemma-2-740m.litertlm`, `gemma-4-E2B-it.litertlm`, `gemma-4-E4B-it.litertlm`.
  * CPU/WASM fallback (`.task`/`.tflite`): `laya_s256.task`, `laya_s512.task`. (Do not use GLiNER2.5-Decide on Web.)
* **Lifecycle:** `createFromOptions` -> `prewarm(schema)` -> `evaluateBoolean` / `evaluateChoice` / `evaluateScore` / `classify` -> `close()`.

```ts
import {
  DecisionMaker,
  FilesetResolver,
  type BooleanQuestion,
  type ChoiceQuestion,
  type ScoreQuestion,
} from "@mediapipe/tasks-decision";

const wasm = await FilesetResolver.forDecisionTasks(
  "[https://cdn.jsdelivr.net/npm/@mediapipe/tasks-decision@1.4.0/wasm](https://cdn.jsdelivr.net/npm/@mediapipe/tasks-decision@1.4.0/wasm)"
);

const maker = await DecisionMaker.createFromOptions(wasm, {
  baseOptions: {
    // Use modelAssetBuffer: Uint8Array when loading from OPFS cache
    modelAssetPath:
      "[https://huggingface.co/litert-community/embeddinggemma-2-text-270m-litert-lm/resolve/main/embeddinggemma-2-text-270m.litertlm](https://huggingface.co/litert-community/embeddinggemma-2-text-270m-litert-lm/resolve/main/embeddinggemma-2-text-270m.litertlm)",
    delegate: "GPU", // Defaults to "GPU" on Web; use "CPU" only for .task/.tflite (e.g. Laya)
  },
  maxNumTokens: 512,
});

const choiceQ: ChoiceQuestion = {
  criteria: {
    combat: "Physical violence, weapons, or tactical fighting.",
    dialogue: "Conversation, persuasion, or social exchange.",
    exploration: "Searching rooms, travel, or inspecting objects.",
  },
  normalizePrior: true,
};

const choice = await maker.evaluateChoice("I draw my sword and rush the guard.", choiceQ);
// choice -> { selectedKey, probabilities, predictionSet, confidence }

const boolRes = await maker.evaluateBoolean("I hand over the gold coins.", {
  condition: "The character paid money or completed a transaction.",
} satisfies BooleanQuestion);
// boolRes -> { value, probabilityTrue, confidence }

const scoreRes = await maker.evaluateScore("The merchant glares suspiciously.", {
  rubric: ["hostile", "suspicious", "neutral", "friendly"],
} satisfies ScoreQuestion);
// scoreRes -> { selectedKey, expectedScore, probabilities, confidence }

maker.close();
```

---

## 2. `@mediapipe/tasks-retrieval` (`UniversalEmbedder` + `SemanticRetriever`)

* **Models:** `embeddinggemma-2-text-270m.litertlm` (text), `embeddinggemma-2-text-vision-440m.litertlm` (text + image, ~376 MB), `embeddinggemma-2-740m.litertlm` (text + image + 16 kHz audio). Requires WebGPU on Web; not supported in Safari/WebKit.
* **Memory sharing:** Pass `embedder.getProvider()` into `SemanticRetriever.createFromComponents(...)` (or share across tasks) so weights are loaded only once. Dispose the retriever before closing the embedder.

```ts
import {
  DefaultTextChunker,
  FilesetResolver,
  MemoryVectorStore,
  SemanticRetriever,
  UniversalEmbedder,
} from "@mediapipe/tasks-retrieval";

const wasm = await FilesetResolver.forRetrievalTasks(
  "[https://cdn.jsdelivr.net/npm/@mediapipe/tasks-retrieval](https://cdn.jsdelivr.net/npm/@mediapipe/tasks-retrieval)@<ver>/wasm"
);

const embedder = await UniversalEmbedder.createFromOptions(wasm, {
  baseOptions: {
    modelAssetPath: MODEL_URL, // or modelAssetBuffer: Uint8Array
    delegate: "GPU",
  },
  l2Normalize: true,
});

// Direct embedding + cosine similarity (useful with custom Dexie/BM25 hybrid stores)
const a = await embedder.embedText("The tavern burned down on Tuesday.");
const b = await embedder.embedText("Fire destroyed the inn.");
const sim = UniversalEmbedder.cosineSimilarity(a.embeddings[0], b.embeddings[0]);

// Or built-in SemanticRetriever
const retriever = await SemanticRetriever.createFromComponents({
  vectorStore: new MemoryVectorStore(),
  chunker: new DefaultTextChunker(512, 64),
  providers: [embedder.getProvider()],
});

await retriever.insertDocument("mem_1", "The tavern burned down on Tuesday.", {
  tag: "world_event",
});
const hits = await retriever.retrieve("What happened to the inn?", {
  limit: 3,
  metadataFilter: { tag: "world_event" },
});
```

---

## 3. `@mediapipe/tasks-audio` (`TextToSpeech` & `AudioTranscriber`)

* **TTS Models:** `kokoro_int8_gpu_fp16.litertlm` (Kokoro-82M; CPU acoustic stage + GPU vocoder with CPU fallback), `pocket_tts_int8.litertlm` / `pocket_tts_en_int8.litertlm` (CPU), `phonon_int8.litertlm` (~88 MB, CPU). Output is 24 kHz mono `Float32Array` PCM.
* **ASR Model:** `parakeet_tdt_0.6b_v3_5s_i8_stateful.litertlm` (~590–615 MB, WebGPU default). Input is 16 kHz mono `Float32Array`.

```ts
import { FilesetResolver, TextToSpeech } from "@mediapipe/tasks-audio";

const wasm = await FilesetResolver.forAudioTasks(
  "[https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio](https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio)@<ver>/wasm"
);

const tts = await TextToSpeech.createFromOptions(wasm, {
  baseOptions: { modelAssetPath: TTS_MODEL_URL, delegate: "CPU" },
});

// Unary synthesis
const audioRes = await tts.synthesize("The gate swings shut behind you.");
// audioRes -> { samples: Float32Array, sampleRateHz: 24000, wordTimestamps }

// Streaming synthesis (clause-by-clause)
const stream = tts.synthesizeStream("First clause. Second clause.");
for await (const chunk of stream) {
  // chunk -> { samples, sampleRateHz, chunkIndex, isFinal }
}

tts.close();
```

---

## 4. `@litert-lm/core` (LiteRT-LM Web API)

Replaces deprecated `@mediapipe/tasks-genai` for browser `.litertlm` LLMs and standalone embeddings.

* **Model input types:** URL string, `hf://<org>/<repo>` (or `hf://<org>/<repo>@<rev>/<file>`), `Blob` / `File` (ideal for OPFS), or `ReadableStream<Uint8Array>`.
* **Threading quirk:** Published `@litert-lm/core` Web WASM binaries are single-threaded (`numThreads` does not parallelize Web CPU execution). Treat `@litert-lm/core` as a **WebGPU-first** runtime.

```ts
import { Backend, EmbeddingEngine, Engine } from "@litert-lm/core";

// A. Generative LLM (Gemma 4 E2B / E4B on WebGPU)
const engine = await Engine.create({
  model: "hf://litert-community/gemma-4-E2B-it-litert-lm", // or File/Blob from OPFS
  mainExecutorSettings: { maxNumTokens: 8192 },
});

const conversation = await engine.createConversation();
const stream = conversation.sendMessageStreaming("Summarize the scene in 2 lines.");
for await (const chunk of stream) {
  for (const item of chunk.content) {
    if (item.type === "text") processChunk(item.text);
  }
}
// Cancel mid-stream with conversation.cancel() or breaking out of the loop
await engine.delete();

// B. Standalone EmbeddingEngine (EmbeddingGemma 2)
const embedEngine = await EmbeddingEngine.create({
  model: EMBEDDING_MODEL_BLOB_OR_URL,
  backend: Backend.GPU,
  maxInputLength: 512,
});
// Returns { embedding: number[], inputLength, truncatedLength, numChunks } — always unwrap `.embedding`
const { embedding } = await embedEngine.computeEmbedding("Input text to embed");
await embedEngine.delete();
```

---

## 5. Official Verification Sources

* **Canonical Web samples:** `https://github.com/google-ai-edge/mediapipe-samples-web` (`src/tasks/<task>.ts`)
* **Markdown docs pattern:** Append `.md.txt` to any `https://developers.google.com/edge/...` documentation URL.
