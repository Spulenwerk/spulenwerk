<script lang="ts">
	import Verlauf from '#lib/Verlauf.svelte';
	import { datum, dauer, euro, gr, mb, minuten, slotName, titel, verdruckt } from '#lib/typen.ts';
	import { t } from '#lib/sprache.ts';
	let { data } = $props();
	const d = $derived(data.druck);
	const von = (id: number | null) => data.spulen.find((s) => s.id === id);
</script>

<svelte:head><title>{d.name} · Spulenwerk</title></svelte:head>
<p><a href="/drucke">{t('Alle Drucke')}</a></p>
<div class="kopf">
	{#if data.bild}<img src="/drucke/{d.id}/bild" alt={t('Vorschau von {0}', d.name)} />{/if}
	<div>
		<h1>{d.name}</h1>
		<p>{datum(d.started_at)}. {d.status === 'laeuft' ? t('Läuft, {0} %.', d.prozent) : d.status === 'abgebrochen' ? t('Bei {0} % abgebrochen, die Gramm sind geschätzt.', d.prozent) : t('Fertig in {0}', dauer(minuten(d)))}{d.plan_min ? t(' Geplant: {0}', dauer(d.plan_min)) : ''}</p>
		{#if d.hinweis}<p class="leise">{d.hinweis}</p>{/if}
		<ul>
			{#each d.filamente as f (f.id)}{@const s = von(f.spool_id)}
				<li><i style:background={f.farbe || null}></i><span>{#if s}<a href="/s/{s.code}">{s.color}, {titel(s)}</a>{:else}{f.typ}{t(', keine Spule')}{/if}<br /><small class="leise">{slotName(f.slot || 'ext')}{f.erledigt === 'gebucht' ? t(', abgebucht') : f.erledigt === 'gewogen' ? t(', im gewogenen Rest enthalten') : f.erledigt === 'ignoriert' ? t(', nicht abgebucht') : d.status === 'laeuft' ? t(', wird am Ende abgebucht') : t(', noch offen')}</small></span><span class="zahl">{gr(verdruckt(d.status === 'laeuft' ? { ...d, status: 'fertig' } : d, f.g), 2)}</span></li>
			{/each}
		</ul>
		{#if data.datei}<p class="reihe"><a class="knopf" href="/drucke/{d.id}/datei" download>{t('Druckdatei laden')} <small class="leise">&nbsp;{mb(data.datei)}</small></a></p>{/if}
		{#if data.kosten}<p>{t('Materialkosten:')} <strong class="zahl">{euro(data.kosten.cent)}</strong>{data.kosten.vollstaendig ? '' : t(' (nicht alle Spulen haben einen Preis)')}</p>{/if}
	</div>
</div>
{#if data.werte.length > 1}
	<section class="karte kurven">
		<Verlauf name={t('Düse')} einheit="°C" punkte={data.werte.map((w) => ({ t: w.t, v: w.duese }))} />
		<Verlauf name={t('Bett')} einheit="°C" punkte={data.werte.map((w) => ({ t: w.t, v: w.bett }))} />
		<Verlauf name={t('Kammer')} einheit="°C" punkte={data.werte.map((w) => ({ t: w.t, v: w.kammer }))} />
	</section>
{/if}

<style>
	.kopf { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 28px; align-items: start; margin-bottom: 22px; }
	img { width: 100%; max-width: 420px; background: var(--karte); border-radius: 6px; }
	h1 { font-size: clamp(2rem, 5vw, 3.2rem); overflow-wrap: anywhere; } p { margin: 10px 0; max-width: 60ch; }
	ul { list-style: none; padding: 0; margin: 18px 0; } li { display: flex; gap: 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--linie); } li .zahl { margin-left: auto; white-space: nowrap; }
	i { flex: 0 0 26px; height: 26px; border-radius: 50%; border: 2px solid var(--flansch); }
	.kurven { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 26px; }
</style>
