<script lang="ts">
  import type { Attachment } from "svelte/attachments";
  import { usePortalRegistry } from "./portal-registry.svelte";

  interface Props {
    portalId: string;
    nodeId: string;
  }

  let { portalId, nodeId }: Props = $props();
  const registry = usePortalRegistry();

  function attachPortal(getIds: () => { portalId: string; nodeId: string }): Attachment<HTMLDivElement> {
    return (targetContainer) => {
      $effect(() => {
        const { portalId: targetId, nodeId: currentNodeId } = getIds();
        const currentTarget = registry.getCurrentTarget(currentNodeId);
        const element = registry.getNodeReference(currentNodeId);

        if (currentTarget === targetId && element && targetContainer.firstElementChild !== element) {
          targetContainer.appendChild(element);
        }
      });

      return () => {
        const { portalId: targetId, nodeId: currentNodeId } = getIds();
        registry.reclaimToLimbo(currentNodeId, targetId);
      };
    };
  }
</script>

<div
  class="portal-slot-wrapper contents"
  data-portal-id={portalId}
  {@attach attachPortal(() => ({ portalId, nodeId }))}
></div>
