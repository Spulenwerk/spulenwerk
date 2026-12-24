<script lang="ts">
	import { enhance } from '$app/forms';
	import { dauer, datum, gr, mb } from '#lib/typen.ts';
	import Lizenz from '#lib/Lizenz.svelte';
	import { t } from '#lib/sprache.ts';
	let { data, form } = $props();
	let filter = $state('');
	const liste = $derived(filter ? data.projekte.filter((p) => p.ampel.farbe === 'gruen') : data.projekte);
	let laedt = $state(false);
</script>

<svelte:head><title>{t('Projekte')} · Spulenwerk</title></svelte:head>
<h1>{t('Projekte')}</h1>
<p>{t('Deine 3MF-Dateien aus Bambu Studio.')} {data.studio ? t('Projekte, die du in Bambu Studio speicherst, erscheinen hier von selbst.') : t('Lade am besten die geslicte Datei hoch, dann sind Gramm und Dauer gleich dabei.')} {t('Druckdateien aus der Cloud findest du beim jeweiligen')} <a href="/drucke">{t('Druck')}</a>.</p>

<form class="reihe karte" method="POST" action="?/hochladen" enctype="multipart/form-data" use:enhance={() => { laedt = true; return async ({ update }) => { await update(); laedt = false; }; }}>
	<label>{t('3MF-Datei')}<input type="file" name="datei" accept=".3mf" required /></label>
	<button class="knopf voll" disabled={laedt}>{laedt ? t('Lädt hoch …') : t('Hochladen')}</button>
</form>
{#if form?.fehler}<p class="fehler" role="alert">{form.fehler}</p>{:else if form?.ok}<p role="status">{form.ok}</p>{/if}

{#if data.projekte.length}
	<div class="reihe filter"><button class="chip" aria-pressed={filter === 'verkauf'} onclick={() => (filter = filter ? '' : 'verkauf')}>{t('Darf ich verkaufen')}</button></div>
	{#if !liste.length}<p class="leise">{t('Kein Projekt mit klarer Verkaufserlaubnis.')}</p>{/if}
	<ul class="liste">
		{#each liste as p (p.id)}
			<li class="karte">
				{#if p.bild}<img src="/projekte/{p.id}/bild?v={p.hash.slice(0, 8)}" alt="" loading="lazy" width="96" height="96" />{:else}<span class="ohne" aria-hidden="true"></span>{/if}
				<div class="text">
					<strong>{p.name}</strong>
					<small class="leise">{p.quelle === 'studio' ? t('Aus Bambu Studio') : t('Hochgeladen')}, {datum(p.geaendert_at)} · {mb(p.groesse)}{p.plan_g ? ` · ${gr(p.plan_g)}` : ''}{p.plan_min ? ` · ${dauer(p.plan_min)}` : ''}{p.plan_g === null ? t(' · noch nicht geslict') : ''}</small>
					<details><summary><Lizenz a={p.ampel} /></summary><p class="leise">{p.ampel.text}</p>
						{#if p.erlaubnis || p.ampel.farbe !== 'gruen'}<form method="POST" action="?/erlaubnis" use:enhance><input type="hidden" name="id" value={p.id} /><button class="knopf" name="ja" value={p.erlaubnis ? '0' : '1'}>{p.erlaubnis ? t('Erlaubnis entfernen') : t('Ich darf es verkaufen')}</button></form>{/if}</details>
				</div>
				<div class="reihe aktionen">
					{#if data.geplant.includes(p.id)}<a class="knopf" href="/geplant">{t('Geplant')}</a>{:else}<form method="POST" action="?/einreihen" use:enhance><input type="hidden" name="id" value={p.id} /><button class="knopf voll">{t('Einreihen')}</button></form>{/if}
					<a class="knopf" href="/projekte/{p.id}/datei" download>{t('Laden')}</a>
					<form method="POST" action="?/loeschen" use:enhance={({ cancel }) => { if (!confirm(t('{0} löschen?', p.name))) cancel(); }}>
						<input type="hidden" name="id" value={p.id} /><button class="knopf">{t('Löschen')}</button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
{:else}<p class="leise">{t('Noch keine Projekte.')}</p>{/if}

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; } p { max-width: 70ch; }
	form.karte { margin: 22px 0; } form.karte label { flex: 1 1 260px; }
	.liste { list-style: none; padding: 0; display: grid; gap: 10px; margin-top: 22px; }
	li { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 18px; padding: 12px 16px; }
	img, .ohne { width: 72px; height: 72px; object-fit: contain; border-radius: 4px; background: var(--grund, #0000); flex: none; }
	.text { flex: 1 1 220px; min-width: 0; display: grid; gap: 4px; } strong { font: 600 1.25rem/1.15 var(--cond); overflow-wrap: anywhere; }
	.aktionen { flex: 0 1 auto; } .filter { margin-top: 22px; } .filter + ul { margin-top: 12px; } summary { cursor: pointer; width: fit-content; } details p { margin: 6px 0 10px; }
</style>
