<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    count?: number;
    header?: Snippet<[title: string]>;
    onchange?: (nextCount: number) => void;
  }

  let { title, count = $bindable(0), header, onchange }: Props = $props();

  const uid = $props.id();
  let doubled = $derived(count * 2);

  function increment() {
    count += 1;
    onchange?.(count);
  }
</script>

<section aria-labelledby="{uid}-title" class="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
  {#if header}
    {@render header(title)}
  {:else}
    <h2 id="{uid}-title" class="text-base font-semibold">{title}</h2>
  {/if}

  <div class="mt-3 flex items-center gap-3">
    <button
      type="button"
      onclick={increment}
      class={{
        "rounded px-3 py-1.5 text-sm font-medium transition-colors": true,
        "bg-amber-500 text-zinc-950 hover:bg-amber-400": count < 10,
        "bg-emerald-500 text-zinc-950 hover:bg-emerald-400": count >= 10,
      }}
    >
      Increment
    </button>
    <span class="text-sm text-zinc-400">
      Count: <strong class="text-zinc-100">{count}</strong> (2x: {doubled})
    </span>
  </div>
</section>
