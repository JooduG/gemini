<script>
  import { SvelteSet } from "svelte/reactivity";

  /** @typedef {{ id: string, label: string }} FilterItem */

  /** @type {{ items: FilterItem[], onselectionchange?: (ids: string[]) => void }} */
  let { items, onselectionchange } = $props();

  const selected = new SvelteSet();
  let selectedCount = $derived(selected.size);

  /** @param {string} id */
  function toggle(id) {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    onselectionchange?.([...selected]);
  }
</script>

<div class="flex flex-col gap-2">
  <p class="text-xs text-zinc-400">Selected: {selectedCount}</p>
  <ul class="flex flex-wrap gap-2">
    {#each items as item (item.id)}
      <li>
        <button
          type="button"
          onclick={() => toggle(item.id)}
          aria-pressed={selected.has(item.id)}
          class={["rounded border px-2.5 py-1 text-xs", selected.has(item.id) ? "border-amber-500 text-amber-400" : "border-zinc-700 text-zinc-300"]}
        >
          {item.label}
        </button>
      </li>
    {/each}
  </ul>
</div>
