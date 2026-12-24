<script lang="ts">
	import { enhance } from '$app/forms';
	import Verlauf from '#lib/Verlauf.svelte';
	import { datum, gr } from '#lib/typen.ts';
	import { feld, n as zahl, t } from '#lib/sprache.ts';
	let { data, form } = $props();
	const meldung = $derived(form as { ok?: string; fehler?: string } | null);
	const reihen = $derived([
		[t('Düse'), '°C', 'duese'], [t('Bett'), '°C', 'bett'], [t('Kammer'), '°C', 'kammer'], [t('Feuchte im AMS'), '%', 'feuchte'], [t('Temperatur im AMS'), '°C', 'amsTemp']
	] as const);
	const h = (n: number) => t('{0} Std.', zahl(n, n < 10 ? 1 : 0));
</script>

<svelte:head><title>{t('Wartung')} · Spulenwerk</title></svelte:head>
<h1>{t('Wartung')}</h1>
{#if meldung?.ok}<p class="fehler" role="status">{meldung.ok}</p>{/if}
{#if meldung?.fehler}<p class="fehler" role="alert">{meldung.fehler}</p>{/if}

<section class="karte">
	<h2>{t('Was ansteht')}</h2>
	<p class="leise">{t('Die Abstände sind Richtwerte, keine Angaben von Bambu. Pass sie an deinen Drucker an.')}</p>
	{#each [...data.wartung].sort((a, b) => b.anteil - a.anteil) as w (w.id)}
		<div class="posten">
			<div><strong>{t(w.name)}{w.faellig ? t(': fällig') : ''}</strong><br /><span class="leise zahl">{t('Seit')} {w.stunden ? t('{0} von {1}', h(w.seit_h), w.stunden) : h(w.seit_h)}, {w.seit_tage === 1 ? t('1 Tag') : t('{0} Tagen', w.seit_tage)}{w.tage ? t(', fällig nach {0}', w.tage) : ''}</span></div>
			<progress max="1" value={Math.min(1, w.anteil)} aria-label={t('{0}, Abstand verbraucht', t(w.name))}></progress>
			<form method="POST" action="?/erledigt" use:enhance><input type="hidden" name="id" value={w.id} /><button class="knopf" class:voll={w.faellig}>{t('Erledigt')}</button></form>
			<details><summary class="leise">{t('Abstand ändern')}</summary>
				<form class="reihe" method="POST" action="?/speichern" use:enhance={() => ({ update }) => update({ reset: false })}><input type="hidden" name="id" value={w.id} /><label>{t('Druckstunden')}<input name="stunden" inputmode="numeric" value={w.stunden ?? ''} /></label><label>{t('Tage')}<input name="tage" inputmode="numeric" value={w.tage ?? ''} /></label><button class="knopf">{t('Speichern')}</button></form>
			</details>
		</div>
	{/each}
</section>

<div class="raster">
	<section class="karte">
		<h2>{t('Düse')}</h2>
		<p><span class="gross zahl">{h(data.duese.stunden)}</span> {gr(data.duese.g, 0)} {t('gedruckt')}{data.duese.seit ? t(', seit {0}', datum(data.duese.seit)) : t(', seit Spulenwerk mitzählt')}.</p>
		<p>{data.duese.schleifend ? t('Davon {0} schleifendes Filament (Carbon, Glasfaser, Glow, Holz …), das die Düse schneller abnutzt.', gr(data.duese.schleifend, 0)) : t('Noch kein schleifendes Filament wie Carbon, Glow oder Holz.')}</p>
		<p class="leise">{t('Der Drucker meldet den Verschleiß nicht selbst, deshalb ist das eine Schätzhilfe.')}</p>
		<form method="POST" action="?/duese" use:enhance={({ cancel }) => { if (!confirm(t('Zähler für eine neue Düse auf null setzen?'))) cancel(); }}><button class="knopf">{t('Neue Düse eingesetzt')}</button></form>
	</section>
	<section class="karte">
		<h2>{t('Druckstunden')}</h2>
		<p><span class="gross zahl">{h(data.stunden)}</span></p>
		<form class="reihe" method="POST" action="?/speichern" use:enhance={() => ({ update }) => update({ reset: false })}><label>{t('Stunden vor Spulenwerk')}<input name="vorher" inputmode="decimal" value={data.vorher ? feld(data.vorher) : ''} /></label><button class="knopf">{t('Speichern')}</button></form>
	</section>
</div>

<section class="karte">
	<div class="kopf"><h2>{t('Temperatur und Feuchte')}</h2><div class="chips">{#each [['24h', t('24 Stunden')], ['7t', t('7 Tage')], ['90t', t('90 Tage')]] as [k, name] (k)}<a class="chip" href="?zeit={k}" aria-current={data.zeit === k} data-sveltekit-noscroll>{name}</a>{/each}</div></div>
	{#if data.werte.length > 1}
		<div class="kurven">{#each reihen as [n, e, k] (k)}<Verlauf name={n} einheit={e} punkte={data.werte.map((w) => ({ t: w.t, v: w[k] }))} />{/each}</div>
	{:else}<p>{t('Noch keine Messwerte. Sie sammeln sich, sobald der Drucker an ist.')}</p>{/if}
</section>

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; } h2 { font-size: 1.5rem; margin-bottom: 8px; }
	.karte { margin-top: 18px; } .karte p { margin: 0 0 12px; max-width: 65ch; }
	.posten { display: grid; grid-template-columns: minmax(200px, 1.4fr) minmax(120px, 1fr) auto; gap: 8px 20px; align-items: center; padding: 12px 0; border-top: 1px solid var(--linie); } .posten details { grid-column: 1 / -1; } .posten details form { max-width: 460px; margin-top: 8px; }
	@media (max-width: 640px) { .posten { grid-template-columns: 1fr; } }
	summary { cursor: pointer; font-size: .88rem; }
	progress { width: 100%; height: 10px; appearance: none; border: 0; border-radius: 99px; overflow: hidden; background: var(--linie); } progress::-webkit-progress-bar { background: var(--linie); } progress::-webkit-progress-value { background: var(--tinte); } progress::-moz-progress-bar { background: var(--tinte); }
	.raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 0 18px; align-items: start; }
	.gross { font: 600 2.2rem/1 var(--cond); margin-right: 8px; }
	.kopf { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; } .chips { display: flex; gap: 8px; flex-wrap: wrap; } .chip { display: grid; place-items: center; text-decoration: none; } .chip[aria-current='true'] { background: var(--tinte); color: var(--karte); }
	.kurven { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 28px; }
</style>
