<script lang="ts">
	/** Ampel: Darf man Drucke dieses Modells verkaufen? */
	import type { Ampel } from './server/lizenz.ts';
	let { a, lang = false }: { a: Ampel; lang?: boolean } = $props();
</script>

<span class="ampel" title={a.text}><i class={a.farbe} aria-hidden="true"></i>{a.kurz}</span>{#if lang}<small class="leise">{a.text}</small>{/if}

<style>
	.ampel { display: inline-flex; align-items: center; gap: 7px; font-weight: 500; font-size: .92rem; } small { display: block; }
	i { width: 11px; height: 11px; border-radius: 50%; border: 2px solid transparent; flex: none; }
	.gruen { background: #2e9e4f; } .gelb { background: #e0a100; } .rot { background: #cf3a32; } .offen { border-color: var(--leise); }
</style>
