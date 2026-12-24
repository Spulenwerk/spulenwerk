<script lang="ts">
	import { dauer, euro } from '#lib/typen.ts';
	import { t } from '#lib/sprache.ts';
	let { data } = $props();
	// Der Drucker ist der Engpass: Was je Stunde am meisten bringt, lohnt sich am ehesten.
	const beste = $derived(data.figuren.length > 1 ? [...data.figuren].filter((f) => (f.kalk.jeStunde ?? 0) > 0).sort((a, b) => b.kalk.jeStunde! - a.kalk.jeStunde!)[0]?.id : undefined);
	const s = (k: (f: (typeof data.figuren)[number]) => number) => data.figuren.reduce((n, f) => n + k(f), 0);
</script>

<svelte:head><title>{t('Produkte')} · Spulenwerk</title></svelte:head>
<h1>{t('Produkte')}</h1>
<p class="reihe"><a class="knopf voll" href="/produkte/neu">{t('Produkt anlegen')}</a><a class="knopf" href="/produkte/annahmen">{t('Strom, Lohn und Gebühren')}</a></p>
{#if data.figuren.length}
	<dl>
		<div><dt>{t('Auf Lager')}</dt><dd class="zahl">{s((f) => f.bestand)}</dd></div>
		<div><dt>{t('Verkauft')}</dt><dd class="zahl">{s((f) => f.verkauft)}</dd></div>
		<div><dt>{t('Einnahmen')}</dt><dd class="zahl">{euro(s((f) => f.erloes))}</dd></div>
		<div><dt>{t('Davon Gewinn, vor Steuern')}</dt><dd class="zahl">{euro(s((f) => f.verdient ?? 0))}</dd></div>
	</dl>
	<div class="karte"><table>
		<thead><tr><th>{t('Produkt')}</th><th>{t('Kosten')}</th><th>{t('Preis')}</th><th>{t('Gewinn je Stück')}</th><th>{t('Druckzeit')}</th><th>{t('Gewinn je Druckstunde')}</th><th>{t('Lager')}</th></tr></thead>
		<tbody>{#each data.figuren as f (f.id)}<tr>
			<td><a href="/produkte/{f.id}">{f.nummer ? `#${f.nummer} ` : ''}{f.name}</a></td>
			<td class="zahl">{f.kalk.kosten === null ? '–' : euro(f.kalk.kosten)}{f.kalk.quelle === 'geplant' ? t(' (geplant)') : ''}</td>
			<td class="zahl">{f.preis_cents !== null ? euro(f.preis_cents) : f.kalk.vorschlag !== null ? t('Vorschlag {0}', euro(f.kalk.vorschlag)) : '–'}</td>
			<td class="zahl">{f.kalk.gewinn === null ? '–' : euro(f.kalk.gewinn)}</td>
			<td class="zahl">{f.kalk.min === null ? '–' : dauer(f.kalk.min)}</td>
			<td class="zahl">{f.kalk.jeStunde === null ? '–' : euro(f.kalk.jeStunde)}{f.id === beste ? ' ★' : ''}</td>
			<td class="zahl">{f.bestand}</td>
		</tr>{/each}</tbody>
	</table></div>
	<p class="leise">{t('★ bringt je Druckstunde am meisten. Ohne eigenen Preis rechnet Spulenwerk mit seinem Vorschlag.')}</p>
{:else}<p>{t('Leg dein erstes Produkt an. Spulenwerk rechnet dann aus, was ein Stück kostet und was du dafür verlangen solltest.')}</p>{/if}

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; } p { max-width: 65ch; }
	dl { display: flex; flex-wrap: wrap; gap: 14px 48px; margin: 24px 0; } dt { color: var(--leise); } dd { margin: 0; font: 600 2.2rem/1 var(--cond); }
	.karte { overflow-x: auto; margin-bottom: 14px; } table { width: 100%; border-collapse: collapse; } th { text-align: left; font-weight: 500; font-size: .9rem; color: var(--leise); } td, th { padding: 10px 18px 10px 0; } td { border-top: 1px solid var(--linie); } td:first-child { font: 600 1.25rem/1.1 var(--cond); }
</style>
