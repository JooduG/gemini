<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { usePortalRegistry } from "./portal-registry.svelte";

  interface Props {
    nodeId: string;
    children: Snippet;
  }

  let { nodeId, children }: Props = $props();
  const registry = usePortalRegistry();

  function registerLimbo(id: string): Attachment<HTMLDivElement> {
    return (containerElement) => {
      const liveNode = containerElement.firstElementChild as HTMLElement | null;
      if (liveNode) {
        registry.registerNode(id, liveNode, containerElement);
      }
      return () => registry.unregisterNode(id);
    };
  }
</script>

<div class="hidden-limbo" style="display: none;" {@attach registerLimbo(nodeId)}>
  <div class="contents-wrapper" style="display: contents;">
    {@render children()}
  </div>
</div>
