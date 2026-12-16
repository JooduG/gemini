import { createContext } from "svelte";

export class FeatureState {
  count = $state(0);
  doubled = $derived(this.count * 2);

  increment() {
    this.count += 1;
  }
}

const [getFeatureContext, setFeatureContext] = createContext<FeatureState>();

export function initFeatureState(): FeatureState {
  const state = new FeatureState();
  setFeatureContext(state);
  return state;
}

export function useFeatureState(): FeatureState {
  return getFeatureContext();
}
