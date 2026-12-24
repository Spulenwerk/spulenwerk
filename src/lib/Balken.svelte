<script lang="ts">
	/** Liegende Balken mit Wert. Farbe nur, wenn es eine Filamentfarbe ist. */
	import { verlauf } from './farbe.ts';
	import { gr } from './typen.ts';
	let { zeilen }: { zeilen: { name: string; g: number; hexes?: string[] }[] } = $props();
	const max = $derived(Math.max(1, ...zeilen.map((z) => z.g)));
</script>

<table>
	<tbody>
		{#each zeilen as z, i (i)}
			<tr title="{z.name}: {gr(z.g)}"><th scope="row">{z.name}</th><td class="bahn">{#if z.g}<span style:width="{(z.g / max) * 100}%" style:background={z.hexes ? verlauf(z.hexes) : 'var(--tinte)'} class:farbe={!!z.hexes}></span>{/if}</td><td class="zahl">{gr(z.g, 0)}</td></tr>
		{/each}
	</tbody>
</table>

<style>
	table { width: 100%; border-collapse: collapse; } th { text-align: left; font-weight: 400; padding: 3px 14px 3px 0; min-width: 5.5em; max-width: 9em; overflow-wrap: break-word; line-height: 1.15; }
	.bahn { width: 100%; } .bahn span { display: block; height: 16px; min-width: 3px; border-radius: 0 4px 4px 0; } .farbe { box-shadow: inset 0 0 0 1px rgb(128 128 128 / .5); }
	td.zahl { text-align: right; white-space: nowrap; padding-left: 12px; } tr:hover { background: color-mix(in srgb, var(--tinte) 7%, transparent); }
</style>
