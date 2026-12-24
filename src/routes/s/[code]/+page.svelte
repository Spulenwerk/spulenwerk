<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Rest from '#lib/Rest.svelte';
	import Spule from '#lib/Spule.svelte';
	import { datum, slotName, titel } from '#lib/typen.ts';
	import { feld, n, waehrung, t } from '#lib/sprache.ts';
	let { data, form } = $props();
	const s = $derived(data.spule);
	// Auf dem Server ist die Adresse des Browsers nicht sicher bekannt, deshalb erst hier.
	let hier = $state('');
	$effect(() => { hier = page.url.origin; });
	const link = $derived(`${data.adresse || hier}/s/${s.code}`);
	let art = $state('gewogen'), brutto = $state(''), prozent = $state(50);
	// svelte-ignore state_referenced_locally
	let tare = $state(data.spule.tare_g?.toString() ?? '');
	const namen = { voll: t('Volle Spule'), gewogen: t('Gewogen'), geschaetzt: t('Geschätzt'), verbrauch: t('Verbrauch') };
	const meldung = $derived(form as { ok?: string; fehler?: string } | null);
</script>

<svelte:head><title>{s.color}, {titel(s)} · Spulenwerk</title></svelte:head>

<div class="kopf">
	<div class="bild"><Spule hexes={s.hexes} anteil={s.rest / s.net_g} gross /></div>
	<div>
		<h1>{s.color}</h1>
		<p class="sorte">{titel(s)} <span class="leise">({s.material})</span></p>
		<p class="rest zahl"><strong>{s.rest} g</strong> {t('von')} {s.net_g} g</p>
		<p class="leise">{s.basis === 'geschaetzt' ? t('Geschätzt, wieg sie bei Gelegenheit nach.') : s.basis === 'gewogen' ? t('Gewogen, Verbrauch seitdem abgezogen.') : t('Voll gestartet, Verbrauch abgezogen.')}{s.location ? t(' Liegt: {0}.', s.location) : ''}</p>
		{#if s.archived_at}
			<form method="POST" action="?/zurueckholen" use:enhance><button class="knopf voll">{t('Doch noch was drauf')}</button></form>
		{:else}
			{#if data.slots.length}
				<form class="reihe" method="POST" action="?/slot" use:enhance>
					<span class="leise">{t('Steckt in')}</span>
					{#each [...data.slots, 'ext'] as x (x)}<button class="chip" name="slot" value={x} aria-pressed={data.slot === x}>{slotName(x)}</button>{/each}
					{#if data.slot}<button class="chip" name="slot" value="">{t('Nicht im Drucker')}</button>{/if}
				</form>
			{/if}
			<form method="POST" action="?/leer" use:enhance><button class="knopf">{t('Spule ist aufgebraucht')}</button></form>
		{/if}
	</div>
</div>

{#if meldung?.ok}<p class="fehler" role="status">{meldung.ok}</p>{/if}
{#if meldung?.fehler}<p class="fehler" role="alert">{meldung.fehler}</p>{/if}

<div class="raster">
	<form class="karte" method="POST" action="?/rest" use:enhance={() => async ({ update }) => { await update({ reset: false }); brutto = ''; }}>
		<h2>{t('Rest neu bestimmen')}</h2>
		<Rest name={t('Wie viel ist drauf?')} hexes={s.hexes} net={s.net_g} bind:tare bind:art bind:brutto bind:prozent />
		<button class="knopf voll">{t('Rest speichern')}</button>
	</form>

	<form class="karte" method="POST" action="?/verbrauch" use:enhance>
		<h2>{t('Verbrauch abbuchen')}</h2>
		<div class="reihe"><label>{t('Gramm')}<input name="g" inputmode="decimal" autocomplete="off" /></label><label>{t('Wofür?')}<input name="note" autocomplete="off" /></label></div>
		<button class="knopf voll">{t('Abbuchen')}</button>
	</form>

	<section class="karte">
		<h2>{t('Verlauf')}</h2>
		<ol>
			{#each data.buchungen as b (b.id)}
				<li><span>{namen[b.kind]}{b.note ? `: ${b.note}` : ''}<br /><small class="leise">{datum(b.at)}</small></span><span class="zahl">{b.delta_g !== null ? `−${n(Math.abs(b.delta_g))}` : b.set_g} g</span></li>
			{/each}
		</ol>
		{#if data.buchungen.length > 1}<form method="POST" action="?/zurueck" use:enhance><button class="knopf">{t('Letzte Buchung zurücknehmen')}</button></form>{/if}
	</section>

	<form class="karte" method="POST" action="?/aendern" use:enhance={() => ({ update }) => update({ reset: false })}>
		<h2>{t('Angaben')}</h2>
		{#key s.id}
			<div class="reihe">
				{#if s.hexes.length === 1}<label style="flex: 0 0 auto">{t('Farbe')}<input type="color" name="hexes" value={s.hexes[0].toLowerCase()} /></label>{/if}
				<label>{t('Farbname')}<input name="color" value={s.color} /></label>
			</div>
			<div class="reihe">
				<label>{t('Volle Spule (g)')}<input name="net_g" inputmode="numeric" value={s.net_g} /></label>
				<label>{t('Leere Spule (g)')}<input name="tare_g" inputmode="numeric" value={s.tare_g ?? ''} /></label>
			</div>
			<div class="reihe">
				<label>{t('Lagerort')}<input name="location" list="orte" autocomplete="off" value={s.location} /></label>
				<label>{t('Preis (')}{waehrung()})<input name="price" inputmode="decimal" value={s.price_cents !== null ? feld(s.price_cents / 100) : ''} /></label>
			</div>
			<label>{t('Notiz')}<textarea name="note" rows="2" value={s.note}></textarea></label>
			<datalist id="orte">{#each data.lagerorte as o (o)}<option value={o}></option>{/each}</datalist>
		{/key}
		<button class="knopf voll">{t('Angaben speichern')}</button>
	</form>

	<section class="karte">
		<h2>{t('Sticker')}</h2>
		<p>{t('Code')} <strong class="code">{s.code}</strong></p>
		<label>{t('Adresse für den NFC-Sticker')}<input readonly value={link} onfocus={(e) => e.currentTarget.select()} /></label>
		<form method="POST" action="?/loeschen" use:enhance={({ cancel }) => { if (!confirm(t('Spule samt Verlauf endgültig löschen?'))) cancel(); }}><button class="knopf">{t('Spule löschen')}</button></form>
	</section>
</div>

<style>
	.kopf { display: grid; grid-template-columns: minmax(150px, 330px) 1fr; gap: clamp(20px, 5vw, 64px); align-items: center; margin: 14px 0 34px; }
	@media (max-width: 560px) { .kopf { grid-template-columns: 1fr; } .bild { width: 210px; } }
	.bild { container-type: inline-size; }
	h1 { font-size: clamp(2.5rem, 7vw, 4.6rem); overflow-wrap: anywhere; }
	p { margin: 8px 0; } .sorte { font-size: 1.15rem; }
	.rest { font-size: 1.15rem; margin-top: 18px; } .rest strong { font: 600 2.6rem/1 var(--cond); }
	.kopf form { margin-top: 18px; } .kopf .reihe { align-items: center; }
	.raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 18px; align-items: start; margin-top: 18px; }
	.karte { display: grid; gap: 16px; } .karte h2 { font-size: 1.5rem; } .karte p { margin: 0; }
	.karte > .knopf, .karte form .knopf { justify-self: start; }
	ol { list-style: none; margin: 0; padding: 0; } li { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--linie); }
	.code { font: 600 1.5rem/1 var(--cond); letter-spacing: .06em; }
</style>
