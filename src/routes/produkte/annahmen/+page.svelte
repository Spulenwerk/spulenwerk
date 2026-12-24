<script lang="ts">
	import { enhance } from '$app/forms';
	import { feld, t } from '#lib/sprache.ts';
	let { data, form } = $props();
	const m = $derived(form as { ok?: string; fehler?: string } | null);
</script>

<svelte:head><title>{t('Strom, Lohn und Gebühren')} · Spulenwerk</title></svelte:head>
<p><a href="/produkte">{t('Alle Produkte')}</a></p>
<h1>{t('Strom, Lohn und Gebühren')}</h1>
<form class="karte" method="POST" use:enhance={() => ({ update }) => update({ reset: false })}>
	{#if m?.ok}<p class="fehler" role="status">{m.ok}</p>{/if}
	{#if m?.fehler}<p class="fehler" role="alert">{m.fehler}</p>{/if}
	<p>{t('Damit rechnet Spulenwerk bei allen Produkten. Es sind Startwerte, pass sie an deinen Tarif, deinen Drucker und deinen Verkaufsweg an.')}</p>
	<div class="felder">{#each data.felder as f (f.k)}<label>{f.name} <span class="leise">({f.einheit})</span><input name={f.k} inputmode="decimal" required value={feld(f.wert)} /></label>{/each}</div>
	<p class="leise">{t('Steuern und Versand sind nicht eingerechnet.')}</p>
	<button class="knopf voll">{t('Speichern')}</button>
</form>

<style>
	h1 { font-size: clamp(2rem, 5vw, 3.2rem); margin-bottom: 18px; } form { max-width: 760px; } p { max-width: 65ch; }
	.felder { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 16px; align-items: end; }
</style>
