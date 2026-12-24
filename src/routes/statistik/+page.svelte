<script lang="ts">
	import Balken from '#lib/Balken.svelte';
	import { verlauf } from '#lib/farbe.ts';
	import { euro, gr, kg, titel } from '#lib/typen.ts';
	import { lokal, t } from '#lib/sprache.ts';
	let { data } = $props();
	const monat = (m: string) => new Date(`${m}-15`).toLocaleDateString(lokal(), { month: 'short', year: 'numeric' });
	// Leere Monate vor dem ersten Verbrauch weglassen.
	const monate = $derived(data.monate.slice(Math.max(0, data.monate.findIndex((m) => m.g > 0))).map((m) => ({ name: monat(m.name), g: m.g })));
</script>

<svelte:head><title>{t('Statistik')} · Spulenwerk</title></svelte:head>
<h1>{t('Statistik')}</h1>
<dl>
	<div><dt>{t('Verdruckt')}</dt><dd class="zahl">{data.gesamt >= 1000 ? kg(data.gesamt) : gr(data.gesamt, 0)}</dd></div>
	<div><dt>{t('Drucke')}</dt><dd class="zahl">{data.drucke}</dd></div>
	{#if data.abgebrochen}<div><dt>{t('Abgebrochen')}</dt><dd class="zahl">{data.abgebrochen}</dd></div>{/if}
	<div><dt>{t('Druckstunden')}</dt><dd class="zahl">{Math.round(data.stunden)}</dd></div>
	{#if data.cent}<div><dt>{t('Material')}{data.ohnePreis ? t(', soweit Preise bekannt') : ''}</dt><dd class="zahl">{euro(data.cent)}</dd></div>{/if}
</dl>

<div class="raster">
	{#if data.gesamt}
		<section class="karte"><h2>{t('Verbrauch je Monat')}</h2><Balken zeilen={monate} /></section>
		<section class="karte"><h2>{t('Nach Material')}</h2><Balken zeilen={data.material} /></section>
		<section class="karte"><h2>{t('Meistgedruckte Farben')}</h2><Balken zeilen={data.farben} /></section>
	{:else}<section class="karte"><h2>{t('Verbrauch')}</h2><p>{t('Hier erscheint dein Verbrauch, sobald der erste Druck abgebucht ist.')}</p></section>{/if}
	<section class="karte">
		<h2>{t('Nachkaufen')}</h2>
		{#if data.nachkaufen.length}
			<ul>{#each data.nachkaufen as x (x.spule.id)}<li><i style:background={verlauf(x.spule.hexes)}></i><a href="/s/{x.spule.code}">{x.spule.color}, {titel(x.spule)}</a><span class="zahl">{x.rest ? t('noch {0}', gr(x.rest, 0)) : t('aufgebraucht')}</span></li>{/each}</ul>
		{:else}<p>{t('Von allem ist genug da.')}</p>{/if}
	</section>
</div>

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; } h2 { font-size: 1.5rem; margin-bottom: 14px; }
	dl { display: flex; flex-wrap: wrap; gap: 14px 48px; margin: 0 0 26px; } dt { color: var(--leise); } dd { margin: 0; font: 600 2.2rem/1 var(--cond); }
	.raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 18px; align-items: start; } p { margin: 0; }
	ul { list-style: none; margin: 0; padding: 0; } li { display: flex; gap: 12px; align-items: center; padding: 9px 0; border-top: 1px solid var(--linie); } li .zahl { margin-left: auto; white-space: nowrap; }
	i { flex: 0 0 22px; height: 22px; border-radius: 50%; border: 2px solid var(--flansch); }
</style>
