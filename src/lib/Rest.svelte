<script lang="ts">
	/** Auswahl „wie viel ist noch drauf“: voll, gewogen oder geschätzt. */
	import Spule from './Spule.svelte';
	import { t } from './sprache.ts';
	let {
		hexes, net, tare = $bindable(''), art = $bindable('voll'), brutto = $bindable(''), prozent = $bindable(50), name
	}: { hexes: string[]; net: number; tare: string; art: string; brutto: string; prozent: number; name: string } = $props();
	const num = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : NaN);
	const g = $derived(art === 'voll' ? net : art === 'geschaetzt' ? Math.round((net * prozent) / 100) : Math.round(num(brutto) - num(tare)));
	const arten = [['voll', t('Voll')], ['gewogen', t('Wiegen')], ['geschaetzt', t('Schätzen')]];
</script>

<fieldset>
	<legend class="label">{name}</legend>
	<div class="wahl">
		{#each arten as [w, t] (w)}
			<label class:an={art === w}><input class="unsichtbar" type="radio" name="art" value={w} bind:group={art} />{t}</label>
		{/each}
	</div>
	<div class="unten">
		<div class="vorschau"><Spule {hexes} anteil={Number.isFinite(g) ? g / net : 0} /></div>
		<div class="werte">
			{#if art === 'gewogen'}
				<div class="reihe">
					<label>{t('Waage zeigt (g)')}<input name="brutto" inputmode="decimal" autocomplete="off" bind:value={brutto} /></label>
					<label>{t('Leere Spule (g)')}<input name="tare_g" inputmode="numeric" autocomplete="off" bind:value={tare} /></label>
				</div>
			{:else if art === 'geschaetzt'}
				<label>{t('Füllstand:')} {prozent} %<input type="range" name="prozent" min="0" max="100" step="1" bind:value={prozent} /></label>
			{/if}
			<p class="zahl" aria-live="polite">{#if Number.isFinite(g) && g >= 0}<strong>{g} g</strong> {t('Filament')}{:else if art === 'gewogen' && Number.isFinite(g)}{t('Weniger als die leere Spule wiegt')}{:else}{t('Beides eintragen, der Rest wird berechnet')}{/if}</p>
		</div>
	</div>
</fieldset>

<style>
	fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
	legend { padding: 0; margin-bottom: 4px; }
	.wahl { display: grid; grid-template-columns: repeat(3, 1fr); border: 1.5px solid var(--tinte); border-radius: 4px; overflow: hidden; }
	.wahl label { display: grid; place-items: center; min-height: 44px; font: 600 1.1rem/1 var(--cond); cursor: pointer; position: relative; }
	.wahl label + label { border-left: 1.5px solid var(--tinte); }
	.wahl .an { background: var(--tinte); color: var(--karte); }
	.wahl label:focus-within { outline: 3px solid var(--tinte); outline-offset: -5px; }
	.wahl .an:focus-within { outline-color: var(--karte); }
	.unten { display: flex; gap: 18px; align-items: center; margin-top: 14px; min-height: 110px; }
	.vorschau { flex: 0 0 92px; }
	.werte { flex: 1; min-width: 0; }
	p { margin: 8px 0 0; } strong { font: 600 1.5rem/1 var(--cond); }
</style>
