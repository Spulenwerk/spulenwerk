<script lang="ts">
	import { enhance } from '$app/forms';
	import Druckstand from '#lib/Druckstand.svelte';
	import Faecher from '#lib/Faecher.svelte';
	import Vorab from '#lib/Vorab.svelte';
	import Kamera from '#lib/Kamera.svelte';
	import { frisch } from '#lib/frisch.ts';
	import { datum, gr, slotName, titel, verdruckt, type Slot, type Spule } from '#lib/typen.ts';
	import { t } from '#lib/sprache.ts';
	let { data, form } = $props();
	const meldung = $derived(form as { ok?: string; fehler?: string } | null);
	const da = $derived(data.spulen.filter((s) => !s.archived_at));
	const von = (id: number | null) => data.spulen.find((s) => s.id === id);
	const fach = $derived<Slot[]>(data.slots.some((x) => x.slot === 'ext') ? data.slots : [...data.slots, { slot: 'ext', spool_id: null, vorige_id: null, typ: '', farbe: '', uuid: null, leer: 0, sorte: '', prozent: null, gewicht: null }]);
	/** Passende Spulen zuerst: gleiches Material, dann ähnlichste Farbe. */
	const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
	const abstand = (a: string, b: string) => (a && b ? rgb(a).reduce((n, v, i) => n + (v - rgb(b)[i]) ** 2, 0) : 0);
	const passend = (typ: string, farbe: string): Spule[] =>
		[...da].sort((a, b) => Number(b.material === typ) - Number(a.material === typ) || abstand(a.hexes[0], farbe) - abstand(b.hexes[0], farbe));
	const label = (s: Spule) => `${s.color}, ${titel(s)} (${s.rest} g, ${s.code})`;
	$effect(() => frisch(10));
</script>

<svelte:head><title>{t('Drucker')} · Spulenwerk</title></svelte:head>
<h1>{t('Drucker')}</h1>
{#if meldung?.ok}<p class="fehler" role="status">{meldung.ok}</p>{/if}
{#if meldung?.fehler}<p class="fehler" role="alert">{meldung.fehler}</p>{/if}

<section class="karte">
	<Druckstand druck={data.druck} stand={data.stand} pause={data.pause} />
	<Faecher slots={data.slots} spulen={data.spulen} druck={data.druck} />
</section>

{#if data.naechster && !data.druck}<div class="vorab"><Vorab naechster={data.naechster} /></div>{/if}

{#if data.kamera}<Kamera />{/if}

{#if data.offen.length}
	<section class="karte">
		<h2>{t('Von welcher Spule?')}</h2>
		<p>{t('Bei diesen Drucken war dem Slot keine Spule zugeordnet.')}</p>
		{#each data.offen as d (d.id)}
			{#each d.filamente.filter((f) => !f.erledigt) as f (f.id)}
				<form class="posten" method="POST" action="?/nachbuchen" use:enhance>
					<input type="hidden" name="id" value={f.id} />
					<div><i style:background={f.farbe || null}></i><span><strong>{gr(verdruckt(d, f.g), 2)}</strong> {f.typ}, {d.name}<br /><small class="leise">{slotName(f.slot || 'ext')}, {datum(d.ended_at ?? d.started_at)}{d.status === 'abgebrochen' ? t(', bei {0} % abgebrochen (geschätzt)', d.prozent) : ''}</small></span></div>
					<label><span class="unsichtbar">{t('Spule')}</span><select name="spule"><option value="">{t('Spule wählen …')}</option>{#each passend(f.typ, f.farbe) as s (s.id)}<option value={s.id}>{label(s)}</option>{/each}</select></label>
					<div class="reihe"><button class="knopf voll">{t('Abbuchen')}</button><button class="knopf" name="ignorieren" value="1">{t('Nicht abbuchen')}</button></div>
				</form>
			{/each}
		{/each}
	</section>
{/if}

<section class="karte">
	<h2>{t('Was steckt wo?')}</h2>
	<p>{t('Bambu-Spulen mit Chip ordnest du einmal zu, danach erkennt Spulenwerk sie selbst. Alle anderen wählst du nach dem Wechseln aus, oder du scannst ihren Sticker.')}</p>
	{#if !da.length}<p>{t('Dafür muss erst eine Spule erfasst sein.')} <a href="/neu">{t('Spule erfassen')}</a></p>{/if}
	{#each fach as x (x.slot)}
		{@const vorige = da.find((s) => s.id === x.vorige_id)}
		<form class="posten" method="POST" action="?/zuordnen" use:enhance>
			<input type="hidden" name="slot" value={x.slot} />
			<div><i style:background={von(x.spool_id)?.hexes[0] ?? (x.farbe || null)}></i><span><strong>{slotName(x.slot)}</strong><br /><small class="leise">{x.leer ? t('Leer') : x.slot === 'ext' ? t('Hinten am Drucker') : `${x.typ || t('Unbekannt')}${x.uuid ? t(', mit Bambu-Chip') : t(', ohne Chip')}`}</small></span></div>
			{#key x.spool_id}
				<label><span class="unsichtbar">{t('Spule in')} {slotName(x.slot)}</span>
					<select name="spule" onchange={(e) => e.currentTarget.form?.requestSubmit()}>
						<option value="">{t('Keine Spule')}</option>
						{#each passend(x.typ, x.farbe) as s (s.id)}<option value={s.id} selected={s.id === x.spool_id}>{label(s)}</option>{/each}
					</select>
				</label>
			{/key}
			<div class="reihe">{#if !x.spool_id && !x.leer && x.slot !== 'ext'}<a class="knopf" href="/neu?slot={x.slot}">{t('Neu erfassen')}</a>{/if}
			{#if !x.spool_id && vorige && !x.leer}<button class="knopf" name="spule" value={vorige.id} onclick={(e) => { const sel = e.currentTarget.form?.querySelector('select'); if (sel) sel.disabled = true; }}>{t('Wieder')} {vorige.color}</button>{/if}</div>
		</form>
	{/each}
</section>


<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; }
	h2 { font-size: 1.5rem; margin-bottom: 8px; }
	.vorab { margin-top: 18px; } .karte { margin-top: 18px; } .karte p { margin: 0 0 12px; max-width: 65ch; }
	.posten { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(220px, 2fr) auto; gap: 12px 18px; align-items: center; padding: 12px 0; border-top: 1px solid var(--linie); }
	@media (max-width: 720px) { .posten { grid-template-columns: 1fr; } }
	.posten > div:first-of-type { display: flex; gap: 12px; align-items: center; }
	i { display: inline-block; flex: 0 0 auto; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--flansch); }
	select { margin: 0; }
</style>
