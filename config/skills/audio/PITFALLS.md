# Web Audio Pitfalls

> Empirical scar tissue for browser Web Audio lifecycles, autoplay unlock, and node cleanup. Read before modifying `AudioContext` code or UI audio controls.

---

## Pitfall 1: Module-Load `AudioContext` Instantiation or Unbounded `resume()` Awaits (Occurrences: 1)

- **Trigger**: Adding audio initialization logic, boot hooks, or early UI sound cues.
- **Wrong Behavior**: Calling `new AudioContext()` at module evaluation time, awaiting `context.resume()` without a timeout when the browser blocks autoplay, or leaving open contexts behind on teardown.
- **Correct Behavior**: Construct the shared `AudioContext` lazily on demand, attach `["click", "touchstart", "keydown"]` `{ once: true }` unlock listeners, bound `context.resume()` with a `1500ms` `Promise.race` timeout so initialization cannot deadlock, and close the context on unmount and `pagehide`.

## Pitfall 2: Assuming Unmuted Boot or Coupling Audio to Reduced Motion (Occurrences: 1)

- **Trigger**: Initializing audio preferences or wiring UI toggles.
- **Wrong Behavior**: Starting audio unmuted on page load or muting audio when `prefers-reduced-motion: reduce` is active.
- **Correct Behavior**: Boot silent (`is_muted = true`, notifications `false`) and keep audio controls independent of `prefers-reduced-motion`.

## Pitfall 3: Leaking Web Audio Nodes After Playback (Occurrences: 1)

- **Trigger**: Playing decoded `AudioBuffer` assets or procedural oscillator cues.
- **Wrong Behavior**: Leaving `OscillatorNode`, `AudioBufferSourceNode`, or `GainNode` connected after playback ends.
- **Correct Behavior**: Wire `source.onended` to clear `source.onended = null`, call `source.disconnect()`, and call `gain.disconnect()` on completion.

## Pitfall 4: Synchronous Playback While `AudioContext` Is Suspended (Occurrences: 1)

- **Trigger**: Firing a sound cue right after page load or returning from a background tab (especially iOS Safari).
- **Wrong Behavior**: Calling `source.start(context.currentTime)` synchronously while `context.state === "suspended"`, queuing a burst of delayed sounds on the next gesture.
- **Correct Behavior**: Check `context.state === "suspended"` and call `context.resume()` with a bounded timeout instead of queuing suspended bursts.
