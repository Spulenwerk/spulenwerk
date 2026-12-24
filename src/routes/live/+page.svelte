<script lang="ts">
	import Faecher from '#lib/Faecher.svelte';
	import Kamera from '#lib/Kamera.svelte';
	import Vorab from '#lib/Vorab.svelte';
	import { frisch } from '#lib/frisch.ts';
	import { dauer } from '#lib/typen.ts';
	import { lokal, region, t } from '#lib/sprache.ts';
	let { data } = $props();
	const d = $derived(data.druck), s = $derived(data.stand), w = $derived(data.stand.werte);
	const uhr = (t: number) => new Date(t).toLocaleTimeString(lokal(), { hour: '2-digit', minute: '2-digit', timeZone: region.zone });
	const grad = (n: number | null | undefined) => (n == null ? '–' : `${Math.round(n)} °C`);
	const ansage = $derived(data.pause && data.pause.art !== 'kommt' ? data.pause : null);
	let gross = $state(false), buehne: HTMLElement;
	const vollbild = () => (document.fullscreenElement ? document.exitFullscreen() : buehne.requestFullscreen()).catch(() => {});
	$effect(() => frisch(5));
</script>

<svelte:head><title>{d ? `${d.prozent} % · ${d.name}` : `${t('Live')} · Spulenwerk`}</title></svelte:head>
<svelte:document onfullscreenchange={() => (gross = !!document.fullscreenElement)} />

<div class="buehne" class:gross bind:this={buehne}>
	<div class="oben">
		<h1>{!s.verbunden ? t('Drucker nicht erreichbar') : ansage ? ansage.titel : d ? d.name : t('Der Drucker ist bereit')}</h1>
		<button class="knopf" onclick={vollbild}>{gross ? t('Vollbild beenden') : t('Vollbild')}</button>
	</div>
	{#if ansage?.text}<p class="ansage" role="alert">{ansage.text}</p>{/if}

	<div class="raster" class:ohne={!data.kamera}>
		{#if data.kamera}<div class="kamera"><Kamera /></div>{/if}
		<div class="spalte">
			{#if d && s.verbunden}
				<section class="karte stand">
					<p class="prozent zahl">{d.prozent}<small>%</small></p>
					<progress max="100" value={d.prozent} aria-label={t('Fortschritt')}></progress>
					<dl class="zahl">
						<div><dt>{t('Schicht')}</dt><dd>{s.schichten ? t('{0} von {1}', s.schicht, s.schichten) : s.schicht}</dd></div>
						{#if s.restMin}<div><dt>{t('Noch')}</dt><dd>{dauer(s.restMin)}</dd></div><div><dt>{t('Fertig um')}</dt><dd>{uhr(data.jetzt + s.restMin * 60_000)}</dd></div>{/if}
					</dl>
					{#if data.pause?.art === 'kommt'}<p class="kommt"><strong>{data.pause.titel}</strong>, {data.pause.text}</p>{/if}
				</section>
			{:else if data.naechster}<Vorab naechster={data.naechster} />
			{:else if data.schlange.length}
				<section class="karte"><h2>{t('Als Nächstes')}</h2><ul>{#each data.schlange as x (x.id)}<li><strong>{x.name}</strong><span class="leise">{x.check.fehlt ? t('{0} im AMS', x.check.fehlt === 1 ? t('eine Farbe fehlt') : t('{0} Farben fehlen', x.check.fehlt)) : x.check.knapp ? t('eine Spule reicht nicht') : t('kann sofort los')}</span></li>{/each}</ul><p><a href="/geplant">{t('Alle geplanten Drucke')}</a></p></section>
			{/if}
			<section class="karte werte"><dl class="zahl">
				<div><dt>{t('Düse')}</dt><dd>{grad(w?.duese)}</dd></div><div><dt>{t('Bett')}</dt><dd>{grad(w?.bett)}</dd></div><div><dt>{t('Kammer')}</dt><dd>{grad(w?.kammer)}</dd></div>
				<div><dt>{t('AMS-Feuchte')}</dt><dd>{w?.feuchte == null ? '–' : `${Math.round(w.feuchte)} %`}</dd></div>
			</dl></section>
		</div>
	</div>
	<section class="karte"><Faecher slots={data.slots} spulen={data.spulen} druck={d} /></section>
</div>

<style>
	.buehne { display: grid; gap: 18px; } .gross { background: var(--wand); padding: 28px; overflow: auto; align-content: start; }
	.oben { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; justify-content: space-between; margin-top: 8px; }
	h1 { font-size: clamp(1.9rem, 5vw, 3.6rem); overflow-wrap: anywhere; flex: 1 1 300px; } h2 { font-size: 1.5rem; margin-bottom: 10px; }
	.ansage { margin: 0; padding: 16px 20px; border: 3px solid var(--tinte); border-radius: 6px; font-size: 1.25rem; font-weight: 500; }
	.raster { display: grid; grid-template-columns: minmax(0, 3fr) minmax(280px, 2fr); gap: 18px; align-items: start; } .raster.ohne { grid-template-columns: 1fr; }
	@media (max-width: 860px) { .raster { grid-template-columns: 1fr; } }
	.spalte { display: grid; gap: 18px; }
	.prozent { margin: 0 0 10px; font: 600 clamp(4rem, 9vw, 7rem)/.85 var(--cond); } .prozent small { font-size: .4em; margin-left: .1em; }
	progress { display: block; width: 100%; height: 12px; margin-bottom: 18px; appearance: none; border: 0; border-radius: 99px; overflow: hidden; background: var(--linie); }
	progress::-webkit-progress-bar { background: var(--linie); } progress::-webkit-progress-value { background: var(--tinte); } progress::-moz-progress-bar { background: var(--tinte); }
	dl { display: flex; flex-wrap: wrap; gap: 14px 30px; margin: 0; } dt { color: var(--leise); font-size: .9rem; } dd { margin: 0; font: 600 1.5rem/1.1 var(--cond); }
	.kommt { margin: 16px 0 0; } ul { list-style: none; margin: 0 0 12px; padding: 0; } li { display: flex; flex-direction: column; padding: 8px 0; border-top: 1px solid var(--linie); } section p:last-child { margin-bottom: 0; }
</style>
