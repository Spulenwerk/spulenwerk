<script lang="ts">
	/** Zuletzt geslicte Platte: Check vor dem Druck. */
	import Bedarf from './Bedarf.svelte';
	import type { Pruefung } from './server/pruefung.ts';
	import { dauer } from './typen.ts';
	import { t } from './sprache.ts';
	let { naechster: n }: { naechster: { name: string; plan_min: number | null; pausen: number[]; schichten: number; check: Pruefung } } = $props();
	const urteil = $derived(n.check.fehlt ? t('Erst Filament wechseln') : n.check.knapp ? t('Filament reicht nicht') : t('Alles bereit'));
</script>

<section class="karte">
	<h2>{urteil}</h2>
	<p>{t('Gerade geslict:')} <strong>{n.name}</strong>{n.plan_min ? `, ${dauer(n.plan_min)}` : ''}, {n.schichten} {t('Schichten')}{n.pausen.length ? t('. Pause in Schicht {0}', n.pausen.join(', ')) : ''}.</p>
	<Bedarf check={n.check} />
</section>

<style>
	h2 { font-size: 1.5rem; margin-bottom: 8px; } p { margin: 0 0 10px; max-width: 65ch; }
</style>
