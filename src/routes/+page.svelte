<script lang="ts">
	import Spule from '#lib/Spule.svelte';
	import Druckstand from '#lib/Druckstand.svelte';
	import Faecher from '#lib/Faecher.svelte';
	import { frisch } from '#lib/frisch.ts';
	import { FAMILIEN, familie, vergleicheFarbe, verlauf } from '#lib/farbe.ts';
	import { KNAPP_G, kg, titel, type Spule as S } from '#lib/typen.ts';
	import { lokal, t } from '#lib/sprache.ts';
	let { data } = $props();

	let suche = $state('');
	let material = $state('');
	let filter = $state<'' | 'knapp' | 'leer'>('');
	let sortierung = $state('farbe');

	const basis = $derived(filter === 'leer' ? data.leer : data.spulen);
	const materialien = $derived([...new Set(data.spulen.map((s) => s.material))].sort());
	const knapp = $derived(data.spulen.filter((s) => s.rest <= KNAPP_G).length);
	const gesamt = $derived(data.spulen.reduce((n, s) => n + s.rest, 0));
	const sichtbar = $derived.by(() => {
		const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
		return basis.filter((s) => {
			if (material && s.material !== material) return false;
			if (filter === 'knapp' && s.rest > KNAPP_G) return false;
			const heu = `${s.brand} ${s.line} ${s.material} ${s.color} ${t(familie(s.hexes))} ${s.location} ${s.code} ${s.note}`.toLowerCase();
			return worte.every((w) => heu.includes(w));
		});
	});
	const gruppen = $derived.by((): [string, S[]][] => {
		if (sortierung === 'rest') return [[t('Wenig zuerst'), [...sichtbar].sort((a, b) => a.rest - b.rest)]];
		if (sortierung === 'neu') return [[t('Zuletzt erfasst'), sichtbar]];
		if (sortierung === 'ort') {
			const orte = [...new Set(sichtbar.map((s) => s.location))].sort((a, b) => (a || 'ÿ').localeCompare(b || 'ÿ', lokal()));
			return orte.map((o) => [o || t('Ohne Lagerort'), sichtbar.filter((s) => s.location === o)]);
		}
		const sortiert = [...sichtbar].sort((a, b) => vergleicheFarbe(a.hexes, b.hexes));
		return FAMILIEN.map((f): [string, S[]] => [t(f), sortiert.filter((s) => familie(s.hexes) === f)]).filter(([, l]) => l.length);
	});
	const band = $derived([...data.spulen].filter((s) => s.rest > 0).sort((a, b) => vergleicheFarbe(a.hexes, b.hexes)));
	$effect(() => frisch(20));
</script>

<svelte:head><title>{t('Farbwand')} · Spulenwerk</title></svelte:head>

{#if !data.spulen.length && !data.leer.length}
	<section class="start">
		<div class="deko">{#each ['#C8102E', '#FF6A13', '#FEC600', '#00AE42', '#0A2989'] as h, i (h)}<div><Spule hexes={[h]} anteil={1 - i * 0.2} /></div>{/each}</div>
		<h1>{t('Deine Farbwand ist noch leer')}</h1>
		<p>{t('Nimm dir eine Kiste Spulen und fang an. Marke und Sorte bleiben stehen, du tippst nur noch Farbe und Füllstand.')}</p>
		<a class="knopf voll" href="/neu">{t('Erste Spule erfassen')}</a>
	</section>
{:else}
	<section class="kopf">
		<h1><span class="zahl">{data.spulen.length}</span> {data.spulen.length === 1 ? t('Spule') : t('Spulen')}, <span class="zahl">{kg(gesamt)}</span></h1>
		<div class="band" aria-hidden="true">
			{#each band as s (s.id)}<a tabindex="-1" href="/s/{s.code}" title="{titel(s)} {s.color}: {s.rest} g" style:flex-grow={s.rest} style:background={verlauf(s.hexes)}></a>{/each}
		</div>
	</section>

	{#if data.slots.length}
		<section class="karte drucker">
			<h2><a href="/drucker">{t('Im Drucker')}</a></h2>
			<Druckstand druck={data.druck} stand={data.stand} pause={data.pause} />
			<Faecher slots={data.slots} spulen={data.spulen} druck={data.druck} />
			{#if data.offen}<p class="frage"><a class="knopf voll" href="/drucker">{data.offen === 1 ? t('Ein Druck braucht') : t('{0} Drucke brauchen', data.offen)} {t('noch eine Spule')}</a></p>{/if}
		</section>
	{/if}

	<div class="leiste">
		<label class="suche"><span class="unsichtbar">{t('Suchen')}</span><input type="search" placeholder={t('Suchen: rot, eSUN, Regal 2 …')} bind:value={suche} /></label>
		<label><span class="unsichtbar">{t('Sortieren')}</span>
			<select bind:value={sortierung}><option value="farbe">{t('Nach Farbe')}</option><option value="rest">{t('Nach Rest')}</option><option value="ort">{t('Nach Lagerort')}</option><option value="neu">{t('Neueste zuerst')}</option></select>
		</label>
		<div class="chips">
			{#each materialien as m (m)}<button class="chip" aria-pressed={material === m} onclick={() => (material = material === m ? '' : m)}>{m}</button>{/each}
			<button class="chip" aria-pressed={filter === 'knapp'} onclick={() => (filter = filter === 'knapp' ? '' : 'knapp')}>{t('Fast leer (')}{knapp})</button>
			{#if data.leer.length}<button class="chip" aria-pressed={filter === 'leer'} onclick={() => (filter = filter === 'leer' ? '' : 'leer')}>{t('Aufgebraucht (')}{data.leer.length})</button>{/if}
		</div>
	</div>

	<div class="wand">
	{#each gruppen as [name, liste] (name)}
		<section class="gruppe">
			<h2>{name} <span class="leise zahl">{liste.length}</span></h2>
			<ul>
				{#each liste as s (s.id)}
					<li>
						<a href="/s/{s.code}">
							<Spule hexes={s.hexes} anteil={s.rest / s.net_g} />
							<strong>{s.color}</strong>
							<span class="leise">{titel(s)}</span>
							<span class="zahl rest" class:knapp={s.rest <= KNAPP_G}>{s.basis === 'geschaetzt' ? t(t('ca. ')) : ''}{s.rest} g</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="nichts">{t('Keine Spule passt dazu.')} <button class="knopf" onclick={() => { suche = ''; material = ''; filter = ''; }}>{t('Filter zurücksetzen')}</button></p>
	{/each}
	</div>
{/if}

<style>
	.kopf h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; }
	.band { display: flex; height: 34px; border-radius: 4px; overflow: hidden; border: 3px solid var(--flansch); background: var(--flansch); }
	.band a { min-width: 3px; transition: flex-grow .2s; }
	.drucker { margin-top: 22px; } .drucker h2 { margin-bottom: 8px; } .frage { margin: 18px 0 0; }
	.leiste { display: flex; flex-wrap: wrap; gap: 10px; margin: 22px 0 8px; align-items: center; }
	.leiste input, .leiste select { margin: 0; }
	.suche { flex: 1 1 240px; max-width: 420px; }
	.chips { display: flex; gap: 8px; flex-wrap: wrap; }
	/* Farbgruppen fließen nebeneinander, damit breite Schirme gefüllt werden. */
	.wand { --spule: 132px; --luecke: 24px; display: flex; flex-wrap: wrap; gap: 34px 56px; margin-top: 28px; }
	@media (max-width: 560px) { .wand { --luecke: 14px; --spule: calc((100vw - 32px - 2 * var(--luecke)) / 3); } }
	.gruppe { max-width: 100%; }
	h2 { font-size: 1.5rem; margin-bottom: 14px; }
	ul { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 24px var(--luecke); }
	li { width: var(--spule); }
	li a { display: flex; flex-direction: column; text-decoration: none; line-height: 1.2; }
	li :global(.spule) { transition: transform .18s; }
	li a:hover :global(.spule) { transform: rotate(-14deg) scale(1.04); }
	strong { font: 600 1.15rem/1.1 var(--cond); margin-top: 11px; overflow-wrap: anywhere; }
	li .leise { font-size: .84rem; }
	.rest { align-self: start; font-weight: 500; margin-top: 4px; }
	.rest.knapp { background: var(--tinte); color: var(--karte); padding: 1px 7px; border-radius: 3px; }
	.start { max-width: 560px; padding: 6vh 0; }
	.start h1 { font-size: clamp(2.2rem, 6vw, 3.6rem); margin: 34px 0 12px; }
	.start p { font-size: 1.1rem; margin: 0 0 24px; }
	.deko { display: flex; } .deko > div { width: 30%; margin-right: -7%; }
	.nichts { margin-top: 40px; }
</style>
