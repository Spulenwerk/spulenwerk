<script lang="ts">
	import { datum, dauer, euro, gr, minuten, verdruckt, type Druck } from '#lib/typen.ts';
	import { t } from '#lib/sprache.ts';
	let { data } = $props();
	const summe = (d: Druck) => d.filamente.reduce((n, f) => n + verdruckt(d.status === 'laeuft' ? { ...d, status: 'fertig' } : d, f.g), 0);
</script>

<svelte:head><title>{t('Drucke')} · Spulenwerk</title></svelte:head>
<h1>{t('Drucke')}</h1>
{#if !data.drucke.length}<p>{t('Noch kein Druck. Sobald der Drucker loslegt, erscheint er hier.')}</p>{/if}
<ul>
	{#each data.drucke as d (d.id)}
		<li><a class="karte" href="/drucke/{d.id}">
			<div class="bild">{#if d.bild}<img src="/drucke/{d.id}/bild" alt="" loading="lazy" />{:else}<span class="leise">{t('Kein Bild')}</span>{/if}</div>
			<strong>{d.name}</strong>
			<span class="leise">{datum(d.started_at)}</span>
			<span>{d.status === 'laeuft' ? t('Läuft, {0} %', d.prozent) : d.status === 'abgebrochen' ? t('Bei {0} % abgebrochen', d.prozent) : t('Fertig in {0}', dauer(minuten(d)))}</span>
			<span class="zahl werte">{#each d.filamente as f (f.id)}<i style:background={f.farbe || null}></i>{/each}{d.filamente.length ? gr(summe(d)) : t('Gramm unbekannt')}{d.kosten ? `, ${euro(d.kosten.cent)}` : ''}</span>
		</a></li>
	{/each}
</ul>

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; }
	a { display: flex; flex-direction: column; gap: 3px; text-decoration: none; height: 100%; padding: 14px; line-height: 1.25; } a:hover strong { text-decoration: underline; }
	.bild { aspect-ratio: 1; display: grid; place-items: center; background: var(--wand); border-radius: 4px; margin-bottom: 8px; overflow: hidden; } img { width: 100%; height: 100%; object-fit: contain; }
	strong { font: 600 1.2rem/1.1 var(--cond); overflow-wrap: anywhere; }
	.werte { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; } i { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--flansch); }
</style>
