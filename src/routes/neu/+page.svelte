<script lang="ts">
	import { enhance } from '$app/forms';
	import Rest from '#lib/Rest.svelte';
	import Scanner from '#lib/Scanner.svelte';
	import { untrack } from 'svelte';
	import Spule from '#lib/Spule.svelte';
	import { oklch, vergleicheFarbe, verlauf, familie } from '#lib/farbe.ts';
	import { titel, type KatalogFarbe, type KatalogLinie, type Spule as S, type Vorschlag } from '#lib/typen.ts';
	import { waehrung, t } from '#lib/sprache.ts';
	let { data } = $props();

	let marke = $state('');
	let linien = $state<KatalogLinie[]>([]);
	let linieIdx = $state(-1);
	let eigen = $state(false);
	let farbe = $state<KatalogFarbe | null>(null);
	let farbsuche = $state('');
	let eMaterial = $state('PLA'), eSorte = $state(''), eName = $state(''), eHex = $state('#808080');
	let net = $state('1000'), tare = $state('');
	let art = $state('voll'), brutto = $state(''), prozent = $state(50), anzahl = $state('1');
	let ort = $state(''), preis = $state('');
	let fehler = $state(''), laeuft = $state(false);
	let erfasst = $state<S[]>([]);

	const markeInfo = $derived(data.marken.find((m) => m.name.toLowerCase() === marke.trim().toLowerCase()));
	// Nur die ID beobachten: nach dem Speichern kommen neue Datenobjekte, die Auswahl soll stehen bleiben.
	const markeId = $derived(markeInfo?.id);
	const linie = $derived(linien[linieIdx]);
	const frei = $derived(eigen || (!!marke.trim() && !markeInfo));
	const farben = $derived.by(() => {
		if (!linie) return [];
		const q = farbsuche.toLowerCase();
		return linie.colors.filter((c) => !q || c.name.toLowerCase().includes(q) || t(familie(c.hex)).toLowerCase().includes(q)).sort((a, b) => vergleicheFarbe(a.hex, b.hex));
	});
	const hexes = $derived(frei ? [eHex] : (farbe?.hex ?? []));

	let anfrage = 0;
	$effect(() => {
		const id = markeId, nr = ++anfrage;
		linien = []; linieIdx = -1; farbe = null; eigen = false;
		if (!id) { const v = untrack(() => wunsch); if (v) setze(v); return; }
		fetch(`/katalog/${id}`).then(async (r) => {
			if (!r.ok) throw 0;
			const l: KatalogLinie[] = await r.json();
			if (nr !== anfrage) return;
			linien = l;
			if (wunsch) setze(wunsch);
		}).catch(() => { if (nr !== anfrage) return; if (wunsch) setze(wunsch); fehler = t('Der Farbkatalog ließ sich nicht laden. Du kannst die Farbe von Hand eintragen.'); });
	});

	// Barcode oder AMS-Chip füllt das Formular vor.
	let wunsch: Vorschlag | null = null;
	let barcode = $state(''), auswahl = $state<Vorschlag[]>([]), hinweis = $state(''), kompakt = $state(false);
	// svelte-ignore state_referenced_locally
	let slot = $state(data.ausSlot);
	function uebernehmen(v: Vorschlag) {
		auswahl = []; fehler = ''; wunsch = v;
		if (marke === v.brand && (linien.length || !markeId)) setze(v);
		else marke = v.brand; // der Katalog lädt, danach läuft setze()
	}
	function setze(v: Vorschlag) {
		wunsch = null;
		const i = linien.findIndex((l) => l.colors.some((c) => c.id === v.catalog_id));
		const c = i >= 0 ? linien[i].colors.find((x) => x.id === v.catalog_id) : undefined;
		farbsuche = '';
		if (c) { eigen = false; linieIdx = i; farbe = c; kompakt = true; }
		else { eigen = true; eMaterial = v.material; eSorte = v.line; eName = v.color; eHex = v.hexes[0]; }
		net = String(v.net_g); tare = v.tare_g === null ? '' : String(v.tare_g);
	}
	async function gescannt(code: string) {
		barcode = ''; auswahl = []; fehler = ''; hinweis = t('Suche …');
		try {
			const r = await fetch(`/barcode/${code}`);
			if (!r.ok) throw 0;
			const treffer: Vorschlag[] = await r.json();
			barcode = code;
			if (treffer.length === 1) { uebernehmen(treffer[0]); art = 'voll'; hinweis = t('Erkannt: {0}, {1}.', treffer[0].color, titel(treffer[0])); }
			else if (treffer.length) { auswahl = treffer; hinweis = t('Dieser Barcode passt zu mehreren Farben. Welche ist es?'); }
			else { farbe = null; eName = ''; hinweis = t('Diesen Barcode kenne ich noch nicht. Wähl die Spule einmal aus, beim nächsten Mal erkenne ich sie.'); }
		} catch { hinweis = ''; fehler = t('Die Suche hat nicht geklappt. Scann noch mal.'); }
	}
	untrack(() => {
		const a = data.ausSlot;
		if (a?.prozent != null) { art = 'geschaetzt'; prozent = a.prozent; }
		if (a?.vorschlag) uebernehmen(a.vorschlag);
		else if (a?.chip) marke = 'Bambu Lab';
	});

	function waehle(c: KatalogFarbe) {
		farbe = c; fehler = '';
		if (!c.sizes.length) return;
		// 1 kg ist der Normalfall; sonst die erste Größe aus dem Katalog
		const [n, t] = c.sizes.find(([g]) => g === 1000) ?? c.sizes[0];
		net = String(n);
		if (t !== null) tare = String(t);
	}
	const materialien = $derived([...new Set(linien.map((l) => l.material))]);
</script>

<svelte:head><title>{t('Spulen erfassen')} · Spulenwerk</title></svelte:head>
<h1>{t('Spulen erfassen')}</h1>

<div class="raster">
	<form
		class="karte" method="POST" action="?/anlegen"
		use:enhance={() => {
			laeuft = true; fehler = '';
			return async ({ result, update }) => {
				laeuft = false;
				if (result.type === 'success') {
					const d = result.data as { neu?: S[] } | undefined;
					erfasst = [...(d?.neu ?? []), ...erfasst];
					farbe = null; eName = ''; brutto = ''; anzahl = '1';
					if (slot) hinweis = t('Gespeichert und {0} zugeordnet.', slot.name); else hinweis = '';
					barcode = ''; auswahl = []; slot = null;
				} else if (result.type === 'failure') fehler = String(result.data?.fehler ?? t('Das hat nicht geklappt.'));
				else fehler = t('Der Server antwortet nicht. Versuch es gleich noch mal.');
				await update({ reset: false, invalidateAll: true });
			};
		}}
	>
		{#if slot}<p class="fehler">{t('Spule aus')} {slot.name}. {slot.vorschlag ? t('Vom Chip erkannt, prüf kurz Farbe und Füllstand.') : t('Wähl aus, welche es ist.')} <button type="button" class="link" onclick={() => (slot = null)}>{t('Doch eine andere')}</button></p>{/if}
		<Scanner gefunden={gescannt} />
		{#if hinweis}<p class="fehler" role="status">{hinweis} {#if barcode}<button type="button" class="link" onclick={() => { barcode = ''; hinweis = ''; auswahl = []; }}>{t('Barcode verwerfen')}</button>{/if}</p>{/if}
		{#if auswahl.length}<div class="chips">{#each auswahl as v, i (i)}<button type="button" class="chip" onclick={() => { uebernehmen(v); hinweis = ''; }}>{v.color}, {titel(v)}</button>{/each}</div>{/if}
		<input type="hidden" name="barcode" value={barcode} /><input type="hidden" name="slot" value={slot?.slot ?? ''} />
		<div class="marke">
			<label>{t('Marke')}<input name="brand" list="marken" autocomplete="off" bind:value={marke} placeholder={t('z. B. Bambu Lab')} /></label>
			<datalist id="marken">{#each data.marken as m (m.id)}<option value={m.name}></option>{/each}</datalist>
			<div class="chips">{#each data.schnell as m (m)}<button type="button" class="chip" aria-pressed={marke === m} onclick={() => (marke = m)}>{m}</button>{/each}</div>
		</div>

		{#if marke.trim()}
			{#if !frei}
				<label>{t('Sorte')}
					<select bind:value={linieIdx} onchange={() => { farbe = null; farbsuche = ''; kompakt = false; }}>
						<option value={-1} disabled>{t('Sorte wählen')}</option>
						{#each materialien as m (m)}<optgroup label={m}>{#each linien as l, i (i)}{#if l.material === m}<option value={i}>{l.line} ({l.colors.length})</option>{/if}{/each}</optgroup>{/each}
					</select>
				</label>
				<input type="hidden" name="material" value={linie?.material ?? ''} /><input type="hidden" name="line" value={linie?.line ?? ''} />
				<input type="hidden" name="color" value={farbe?.name ?? ''} /><input type="hidden" name="catalog_id" value={farbe?.id ?? ''} />
				{#if linie && kompakt && farbe}
					<div class="erkannt"><span class="tupfer" style:background={verlauf(farbe.hex)}></span><strong>{farbe.name}</strong><button type="button" class="link" onclick={() => (kompakt = false)}>{t('Andere Farbe')}</button></div>
				{:else if linie}
					<div>
						<div class="farbkopf"><span class="label">{t('Farbe')}</span><input type="search" aria-label={t('Farbe suchen')} placeholder={t('Farbe suchen')} bind:value={farbsuche} /></div>
						<div class="farben">
							{#each farben as c (c.id)}
								<button type="button" aria-pressed={farbe?.id === c.id} onclick={() => waehle(c)}>
									<span class="tupfer" style:background={verlauf(c.hex)} style:color={oklch(c.hex[0]).l > 0.65 ? '#000' : '#fff'}>{farbe?.id === c.id ? '✓' : ''}</span>{c.name}
								</button>
							{/each}
						</div>
						<button type="button" class="link" onclick={() => (eigen = true)}>{t('Farbe fehlt? Von Hand eintragen')}</button>
					</div>
				{:else}<button type="button" class="link" onclick={() => (eigen = true)}>{t('Sorte fehlt? Von Hand eintragen')}</button>{/if}
			{:else}
				<div class="reihe">
					<label>{t('Material')}<input name="material" bind:value={eMaterial} /></label>
					<label>{t('Sorte')}<input name="line" bind:value={eSorte} placeholder="z. B. PLA+" /></label>
				</div>
				<div class="reihe">
					<label style="flex: 0 0 auto">{t('Farbe')}<input type="color" bind:value={eHex} /></label>
					<label>{t('Farbname')}<input name="color" bind:value={eName} placeholder="z. B. Feuerrot" /></label>
				</div>
				{#if markeInfo}<button type="button" class="link" onclick={() => (eigen = false)}>{t('Zurück zum Katalog')}</button>{/if}
			{/if}
			<input type="hidden" name="hexes" value={hexes.join(',')} />

			{#if hexes.length}
				<Rest name={t('Wie viel ist drauf?')} {hexes} net={Number(net) || 1000} bind:tare bind:art bind:brutto bind:prozent />
				<div class="reihe">
					<label>{t('Volle Spule (g)')}<input name="net_g" inputmode="numeric" bind:value={net} /></label>
					{#if art === 'voll' && !slot}<label>{t('Anzahl')}<input name="anzahl" inputmode="numeric" bind:value={anzahl} /></label>{/if}
					<label>{t('Lagerort')}<input name="location" list="orte" autocomplete="off" bind:value={ort} /></label>
					<label>{t('Preis (')}{waehrung()})<input name="price" inputmode="decimal" autocomplete="off" bind:value={preis} /></label>
				</div>
				<datalist id="orte">{#each data.lagerorte as o (o)}<option value={o}></option>{/each}</datalist>
				{#if art !== 'gewogen' && tare}<input type="hidden" name="tare_g" value={tare} />{/if}
			{/if}
			{#if fehler}<p class="fehler" role="alert">{fehler}</p>{/if}
			{#if hexes.length}<button class="knopf voll speichern" disabled={laeuft}>{t('Speichern und nächste')}</button>{/if}
		{/if}
	</form>

	<aside aria-live="polite">
		<h2>{t('Eben erfasst')} <span class="leise zahl">{erfasst.length}</span></h2>
		{#if !erfasst.length}<p class="leise">{t('Hier siehst du, was du gerade eingetragen hast.')}</p>{/if}
		<ul>
			{#each erfasst as s (s.id)}
				<li>
					<div class="mini"><Spule hexes={s.hexes} anteil={s.rest / s.net_g} /></div>
					<a href="/s/{s.code}"><strong>{s.color}</strong><br /><span class="leise">{titel(s)}, {s.rest} g</span></a>
					<form method="POST" action="?/loeschen" use:enhance={() => async ({ result }) => { if (result.type === 'success') erfasst = erfasst.filter((x) => x.id !== s.id); }}>
						<input type="hidden" name="code" value={s.code} /><button class="link">{t('Entfernen')}<span class="unsichtbar"> {s.color}</span></button>
					</form>
				</li>
			{/each}
		</ul>
	</aside>
</div>

<style>
	h1 { font-size: clamp(2.1rem, 5vw, 3.2rem); margin: 8px 0 20px; }
	.raster { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(250px, 1fr); gap: 32px; align-items: start; }
	@media (max-width: 860px) { .raster { grid-template-columns: minmax(0, 1fr); } }
	.karte { display: grid; gap: 22px; }
	.chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
	.farbkopf { display: flex; justify-content: space-between; align-items: end; gap: 12px; margin-bottom: 10px; }
	.farbkopf input { max-width: 190px; margin: 0 !important; }
	.farben { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; max-height: 430px; overflow: auto; padding: 4px; }
	.farben button { border: 0; background: none; padding: 5px; border-radius: 4px; cursor: pointer; font-size: .84rem; line-height: 1.15; display: grid; gap: 5px; align-content: start; justify-items: center; text-align: center; overflow-wrap: anywhere; }
	.farben button[aria-pressed='true'] { background: var(--tinte); color: var(--karte); }
	.tupfer { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font-size: 1.4rem; font-weight: 500; box-shadow: inset 0 0 0 1px rgb(128 128 128 / .45); }
	.erkannt { display: flex; gap: 14px; align-items: center; } .erkannt .link { margin-left: auto; }
	.link { border: 0; background: none; padding: 8px 0; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; justify-self: start; text-align: left; }
	.speichern { position: sticky; bottom: max(12px, env(safe-area-inset-bottom)); min-height: 54px; font-size: 1.25rem; }
	aside h2 { font-size: 1.5rem; }
	ul { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 12px; }
	li { display: grid; grid-template-columns: 52px 1fr auto; gap: 14px; align-items: center; }
	li a { text-decoration: none; line-height: 1.2; } strong { font: 600 1.12rem/1.1 var(--cond); }
	li .leise, li .link { font-size: .87rem; }
</style>
