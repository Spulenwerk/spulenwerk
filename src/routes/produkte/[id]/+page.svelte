<script lang="ts">
	import { enhance } from '$app/forms';
	import Figurfelder from '#lib/Figurfelder.svelte';
	import { datum, dauer, euro } from '#lib/typen.ts';
	import { feld, waehrung, t } from '#lib/sprache.ts';
	let { data, form } = $props();
	const m = $derived(form as { ok?: string; fehler?: string } | null);
	const f = $derived(data.figur), k = $derived(data.figur.kalk);
	const preis = $derived(f.preis_cents ?? k.vorschlag);
	const was = { verkauft: t('verkauft'), zugang: t('ins Lager'), abgang: t('aus dem Lager') };
	const zahl = (c: number) => feld(c / 100);
	let wahl = $state('');
	const abgebrochen = $derived(data.frei.find((d) => String(d.id) === wahl)?.status === 'abgebrochen');
</script>

<svelte:head><title>{f.name} · Spulenwerk</title></svelte:head>
<p><a href="/produkte">{t('Alle Produkte')}</a></p>
<h1>{f.nummer ? `#${f.nummer} ` : ''}{f.name}</h1>
{#if m?.ok}<p class="fehler" role="status">{m.ok}</p>{/if}
{#if m?.fehler}<p class="fehler" role="alert">{m.fehler}</p>{/if}

<div class="raster">
	<section class="karte">
		<h2>{t('Was ein Stück kostet')}</h2>
		{#if k.kosten !== null}
			<table><tbody>
				{#each k.posten as p (p.name)}<tr><th scope="row">{p.name}</th><td class="zahl">{euro(p.cent)}</td></tr>{/each}
				<tr class="summe"><th scope="row">{t('Kosten')}</th><td class="zahl">{euro(k.kosten)}</td></tr>
				<tr><th scope="row">{t('Vorgeschlagener Preis')}</th><td class="zahl">{euro(k.vorschlag!)}</td></tr>
				{#if f.preis_cents !== null}<tr><th scope="row">{t('Dein Preis')}</th><td class="zahl">{euro(f.preis_cents)}</td></tr>
				<tr class="summe"><th scope="row">{k.gewinn! < 0 ? t('Verlust') : t('Gewinn')} {t('je Stück')}</th><td class="zahl">{euro(k.gewinn!)} ({Math.round(k.marge! * 100)} %)</td></tr>{/if}
				{#if k.min !== null}<tr><th scope="row">{t('Druckzeit je Stück')}</th><td class="zahl">{dauer(k.min)}</td></tr>{/if}
				{#if k.jeStunde !== null}<tr class="summe"><th scope="row">{t('Gewinn je Druckstunde')}</th><td class="zahl">{euro(k.jeStunde)}</td></tr>{/if}
			</tbody></table>
			<p class="leise">{k.quelle === 'gedruckt' ? t('Aus {0} {1}, Fehldrucke eingerechnet.', k.drucke - k.ohneGramm, k.drucke - k.ohneGramm === 1 ? t('Druck') : t('Drucken')) : t('Aus deinen Planwerten, mit {0} % Fehldrucken.', data.annahmen.ausschuss)}{k.ohnePreis ? t(' Manche Spulen haben keinen Preis, dafür gilt der Ersatzpreis.') : ''}{k.ohneGramm ? t(' {0} ohne Grammzahl nicht mitgerechnet.', k.ohneGramm) : ''} {t('Vor Steuern und Versand.')} <a href="/produkte/annahmen">{t('Annahmen ändern')}</a></p>
		{:else}<p>{t('Ordne einen Druck zu oder trag unten Planwerte ein, dann rechnet Spulenwerk.')}</p>{/if}
	</section>

	<section class="karte">
		<h2>{t('Lager und Verkauf')}</h2>
		{#if data.bild}<img src="/drucke/{data.bild}/bild" alt="" />{/if}
		<dl><div><dt>{t('Auf Lager')}</dt><dd class="zahl">{f.bestand}</dd></div><div><dt>{t('Verkauft')}</dt><dd class="zahl">{f.verkauft}</dd></div><div><dt>{t('Einnahmen')}</dt><dd class="zahl">{euro(f.erloes)}</dd></div></dl>
		<form class="reihe" method="POST" action="?/verkauft" use:enhance><label>{t('Verkauft')}<input name="stueck" inputmode="numeric" value="1" required /></label><label>{t('Preis je Stück (')}{waehrung()})<input name="preis" inputmode="decimal" required value={preis === null ? '' : zahl(preis)} /></label><button class="knopf voll">{t('Eintragen')}</button></form>
		<details><summary>{t('Bestand ändern')}</summary><form class="reihe" method="POST" action="?/lager" use:enhance><label>{t('Stück')}<input name="stueck" inputmode="numeric" required /></label><label>{t('Was')}<select name="art"><option value="zugang">{t('Kommt dazu')}</option><option value="abgang">{t('Geht weg (verschenkt, kaputt)')}</option></select></label><button class="knopf">{t('Ändern')}</button></form></details>
		{#if f.bewegungen.length}<ul>{#each f.bewegungen.slice(0, 20) as b (b.id)}<li><span>{b.stueck} {was[b.art]}{b.art === 'verkauft' ? t(' für {0}', euro(b.erloes_cents)) : ''}<br /><small class="leise">{datum(b.at)}</small></span><form method="POST" action="?/zurueck" use:enhance><input type="hidden" name="bewegung" value={b.id} /><button class="knopf">{t('Löschen')}</button></form></li>{/each}</ul>{/if}
	</section>

	<section class="karte">
		<h2>{t('Drucke dieses Produkts')}</h2>
		{#if data.frei.length}
			<form class="reihe" method="POST" action="?/zuordnen" use:enhance={() => async ({ update }) => { await update(); wahl = ''; }}>
				<label style="flex: 1 1 100%">{t('Druck')}<select name="druck" bind:value={wahl} required><option value="" disabled>{t('Auswählen')}</option>{#each data.frei as d (d.id)}<option value={String(d.id)}>{d.name}, {datum(d.started_at)}{d.status === 'abgebrochen' ? t(', abgebrochen') : ''}</option>{/each}</select></label>
				<label>{t('Stück auf der Platte')}<input name="stueck" inputmode="numeric" value="1" required /></label>{#key wahl}<label>{t('Davon gelungen')}<input name="gut" inputmode="numeric" value={abgebrochen ? '0' : '1'} required /></label>{/key}<button class="knopf voll">{t('Zuordnen')}</button>
			</form>
		{:else}<p>{t('Kein Druck ist noch frei. Nach dem nächsten Druck kannst du ihn hier zuordnen.')}</p>{/if}
		{#if f.drucke.length}<ul>{#each f.drucke as d (d.id)}<li><span><a href="/drucke/{d.id}">{d.name}</a><br /><small class="leise">{d.gut} {t('von')} {d.stueck} {t('gelungen')}</small></span><form method="POST" action="?/loesen" use:enhance><input type="hidden" name="druck" value={d.id} /><button class="knopf">{t('Entfernen')}</button></form></li>{/each}</ul>{/if}
	</section>

	<section class="karte">
		<h2>{t('Angaben')}</h2>
		<form method="POST" action="?/aendern" use:enhance={() => ({ update }) => update({ reset: false })}>{#key f.id}<Figurfelder {f} />{/key}<button class="knopf voll">{t('Speichern')}</button></form>
		<form class="weg" method="POST" action="?/loeschen" use:enhance={({ cancel }) => { if (!confirm(t('{0} mit allen Verkäufen löschen?', f.name))) cancel(); }}><button class="knopf">{t('Produkt löschen')}</button></form>
	</section>
</div>

<style>
	h1 { font-size: clamp(2rem, 5vw, 3.2rem); margin-bottom: 18px; overflow-wrap: anywhere; } h2 { font-size: 1.5rem; margin-bottom: 14px; }
	.raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr)); gap: 18px; align-items: start; margin-top: 18px; }
	table { width: 100%; border-collapse: collapse; } th { text-align: left; font-weight: 400; } td { text-align: right; } td, th { padding: 7px 0; border-top: 1px solid var(--linie); } .summe > * { font-weight: 600; border-top: 2px solid var(--tinte); }
	dl { display: flex; flex-wrap: wrap; gap: 12px 36px; margin: 0 0 18px; } dt { color: var(--leise); } dd { margin: 0; font: 600 2rem/1 var(--cond); }
	img { float: right; width: 96px; border-radius: 4px; background: var(--wand); }
	ul { list-style: none; padding: 0; margin: 16px 0 0; } li { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding: 9px 0; border-top: 1px solid var(--linie); line-height: 1.3; }
	summary { cursor: pointer; padding: 14px 0 8px; } .weg { margin-top: 26px; }
</style>
