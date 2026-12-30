---
name: audio
description: "Web Audio API lifecycle guardrails, lazy AudioContext unlock/teardown, node cleanup, silent boot defaults, and accessible cue design. Use when implementing or reviewing browser audio playback, notification chimes, AudioContext initialization, mute/volume controls, or audio resource cleanup. Do NOT use for CSS animations or View Transitions (use refactoring-ui), static visual tokens, or general framework state management."
---

# Web Audio Lifecycle & Guardrails

Manage browser `AudioContext` lifecycles, master gain, buffer caching, and procedural cues with silent boot defaults, deterministic teardown, and accessibility compliance.

> Read [PITFALLS.md](./PITFALLS.md) before modifying `AudioContext` initialization, audio playback helpers, or mute/volume controls.

## 1. Hardware `AudioContext` Lifecycle

1. **Lazy Creation (Never at Module Load)**: Instantiate the shared `AudioContext` and master `GainNode` only on demand or inside a direct user gesture (`click`, `touchstart`, `keydown` with `{ once: true }` unlock listeners).
2. **Bounded `resume()` Timeout**: Wrap `context.resume()` in a `Promise.race` timeout (`<= 1500ms`) so boot awaits never hang on autoplay-blocked pages.
3. **iOS Background Tab Suspend**: Call `context.resume()` when a suspended context returns to the foreground (`visibilitychange` / next gesture) instead of queuing suspended bursts.
4. **Deterministic Teardown**: Close the `AudioContext` and remove listeners on app unmount and `pagehide`.
5. **Node Cleanup**: On every `AudioBufferSourceNode` / `OscillatorNode`, clear `source.onended = null` and call `.disconnect()` on both the source and its `GainNode` upon completion to prevent Web Audio leaks.

## 2. Defaults, Fallbacks & Accessibility

- **Silent Boot Default**: Start muted in memory (`is_muted = true`, notifications disabled) unless the user explicitly enables audio. Never auto-unmute on page load.
- **Buffer Caching + Failure Backoff**: Cache decoded `AudioBuffer` assets with a failure backoff (e.g., `60s`) on fetch/decode errors, and provide a lightweight procedural fallback tone when offline or unavailable.
- **Sensory Independence**: Never couple audio mute/volume to `prefers-reduced-motion` (independent sensory needs).
- **No Audio-Only Status**: Pair every audio cue with a visible UI state change.
- **Phone-Speaker Frequency Band**: Keep procedural fallback tones within `400 Hz–4 kHz` (avoid `< 300 Hz` or `> 5 kHz`).

## 3. Pre-Done Validation Checklist

### Tier 0 — Ship-Blockers

- [ ] No `AudioContext` constructed at module load time; `resume()` is bounded (`<= 1500ms`).
- [ ] `destroy()` / `close()` is wired on unmount and `pagehide`.
- [ ] Silent boot defaults preserved; mute/volume decoupled from `prefers-reduced-motion`.
- [ ] `source.onended = null` and `.disconnect()` run on completion for every created node.
- [ ] Every audio cue has a visible UI counterpart.

### Tier 1 — Polish

- [ ] Procedural fallback frequencies stay within `400 Hz–4 kHz`.
- [ ] Suspended-context `resume()` handles iOS tab-return (`visibilitychange` / gesture).
- [ ] Fetch/decode errors apply a backoff instead of hammering failed URLs.
