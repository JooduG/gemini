import { createContext, flushSync } from "svelte";
import { SvelteMap } from "svelte/reactivity";

class PortalRegistry {
  #nodes = new SvelteMap<string, HTMLElement>();
  #limboContainers = new SvelteMap<string, HTMLElement>();
  #layoutTargets = new SvelteMap<string, string>();

  registerNode(id: string, node: HTMLElement, limboContainer: HTMLElement) {
    this.#nodes.set(id, node);
    this.#limboContainers.set(id, limboContainer);
    if (!this.#layoutTargets.has(id)) {
      this.#layoutTargets.set(id, "");
    }
  }

  unregisterNode(id: string) {
    this.#nodes.delete(id);
    this.#limboContainers.delete(id);
    this.#layoutTargets.delete(id);
  }

  getCurrentTarget(id: string): string {
    return this.#layoutTargets.get(id) ?? "";
  }

  getNodeReference(id: string): HTMLElement | undefined {
    return this.#nodes.get(id);
  }

  repositionElement(id: string, targetPortalId: string) {
    if (!document.startViewTransition) {
      this.#layoutTargets.set(id, targetPortalId);
      return;
    }

    document.startViewTransition(() => {
      flushSync(() => {
        this.#layoutTargets.set(id, targetPortalId);
      });
    });
  }

  reclaimToLimbo(id: string, portalId: string) {
    if (this.#layoutTargets.get(id) === portalId) {
      this.#layoutTargets.set(id, "");
      const element = this.#nodes.get(id);
      const limbo = this.#limboContainers.get(id);
      if (element && limbo) {
        limbo.appendChild(element);
      }
    }
  }
}

const [getRegistry, setRegistry] = createContext<PortalRegistry>();

export function initPortalRegistry(): PortalRegistry {
  const registry = new PortalRegistry();
  setRegistry(registry);
  return registry;
}

export function usePortalRegistry(): PortalRegistry {
  return getRegistry();
}
