<script lang="ts">
	import { enhance } from '$app/forms';
	import Bedarf from '#lib/Bedarf.svelte';
	import Lizenz from '#lib/Lizenz.svelte';
	import { frisch } from '#lib/frisch.ts';
	import { datum, dauer } from '#lib/typen.ts';
	import { t } from '#lib/sprache.ts';
	let { data, form } = $props();
	$effect(() => frisch(20));
</script>

<svelte:head><title>{t('Geplant')} · Spulenwerk</title></svelte:head>
<h1>{t('Geplant')}</h1>
<p>{t('Oben steht, was mit den Spulen im AMS sofort geht. Ist ein Druck fertig, verschwindet er hier von selbst.')}</p>

<form class="reihe karte" method="POST" action="?/einreihen" use:enhance>
	<label>{t('Projekt')}<select name="projekt"><option value="">{t('Projekt wählen …')}</option>{#each data.projekte as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label>
	<button class="knopf voll">{t('Einreihen')}</button>
</form>
{#if form?.fehler}<p class="fehler" role="alert">{form.fehler}</p>{:else if form?.ok}<p role="status">{form.ok}</p>{/if}

{#if data.schlange.length}
	<ol>
		{#each data.schlange as w (w.id)}
			<li class="karte">
				<div class="kopf">
					{#if w.bild}<img src="/projekte/{w.projekt_id}/bild?v={w.hash.slice(0, 8)}" alt="" width="72" height="72" loading="lazy" />{/if}
					<div><strong>{w.name}</strong>
						<span>{w.check.fehlt ? (w.check.fehlt === 1 ? t('Eine Farbe fehlt im AMS') : t('{0} Farben fehlen im AMS', w.check.fehlt)) : w.check.knapp ? t('Eine Spule reicht nicht') : w.check.posten.length ? t('Kann sofort los') : t('Farben unbekannt')}</span>
						<small class="leise">{w.geslict ? `${w.plan_min ? dauer(w.plan_min) : t('geslict')}${w.pausen.length ? t(', Pause in Schicht {0}', w.pausen.join(', ')) : ''}` : t('Noch nicht geslict, Gramm und Dauer kommen danach')}</small><Lizenz a={w.ampel} /></div>
				</div>
				<Bedarf check={w.check} />
				<div class="reihe"><a class="knopf" href="/projekte/{w.projekt_id}/datei" download>{t('Laden')}</a><form method="POST" action="?/austragen" use:enhance><input type="hidden" name="id" value={w.id} /><button class="knopf">{t('Entfernen')}</button></form></div>
			</li>
		{/each}
	</ol>
{:else}<p class="leise">{t('Noch nichts geplant. Wähl oben ein Projekt aus.')}</p>{/if}

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; } p { max-width: 70ch; } form.karte { margin: 22px 0; }
	ol { list-style: none; margin: 22px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 16px; }
	li { display: flex; flex-direction: column; gap: 12px; } li > .reihe { margin-top: auto; }
	.kopf { display: flex; gap: 14px; align-items: center; } .kopf div { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .kopf strong { font: 600 1.3rem/1.1 var(--cond); overflow-wrap: anywhere; }
	img { width: 72px; height: 72px; object-fit: contain; flex: none; }
</style>
