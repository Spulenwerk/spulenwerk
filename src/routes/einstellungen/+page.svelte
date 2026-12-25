<script lang="ts">
	import { enhance } from '$app/forms';
	import Druckerfelder from '#lib/Druckerfelder.svelte';
	import Regionfelder from '#lib/Regionfelder.svelte';
	import { frisch } from '#lib/frisch.ts';
	import { t } from '#lib/sprache.ts';
	import { datum } from '#lib/typen.ts';
	let { data, form } = $props();
	const m = $derived(form as { ok?: string; fehler?: string } | null);
	const s = $derived(data.stand);
	const lage = $derived(!s.eingerichtet ? t('Noch kein Drucker eingetragen.') : s.verbunden ? t('Verbunden.') : s.problem || t('Verbindung wird aufgebaut …'));
	$effect(() => frisch(5));
	const los = () => ({ update }: { update: (o: { reset: boolean }) => Promise<void> }) => update({ reset: true });
</script>

<svelte:head><title>{t('Einstellungen')} · Spulenwerk</title></svelte:head>
<h1>{t('Einstellungen')}</h1>
{#if m?.ok}<p class="fehler" role="status">{m.ok}</p>{/if}
{#if m?.fehler}<p class="fehler" role="alert">{m.fehler}</p>{/if}

<div class="raster">
	<section class="karte">
		<h2>{t('Drucker')}</h2>
		<p role="status"><strong>{lage}</strong></p>
		<form method="POST" action="?/drucker" use:enhance={() => ({ update }) => update({ reset: false })}>
			<Druckerfelder ip={data.drucker.ip} sn={data.drucker.sn} code={data.drucker.code} />
			<button class="knopf voll">{t('Speichern und verbinden')}</button>
		</form>
		<p class="leise">{data.ffmpeg ? t('Für das Kamerabild muss am Drucker „LAN-Liveview“ eingeschaltet sein.') : t('Für das Kamerabild fehlt auf diesem Rechner das Programm ffmpeg.')}</p>
	</section>

	<section class="karte">
		<h2>{t('Mitteilungen aufs Handy')}</h2>
		<p>{t('Spulenwerk meldet sich, wenn der Drucker anhält, fertig ist oder abbricht. Am einfachsten geht das mit der kostenlosen App ntfy: Thema ausdenken, in der App abonnieren, Adresse hier eintragen. Wer das Thema kennt, kann mitlesen, nimm also etwas schwer zu Erratendes.')}</p>
		<form method="POST" action="?/meldung" use:enhance={los}>
			<div class="reihe">
				<label>{t('Art')}<select name="art" value={data.meldung.art}><option value="ntfy">ntfy</option><option value="webhook">{t('Webhook (Home Assistant, Discord, n8n …)')}</option></select></label>
				<label style="flex: 2 1 240px">{t('Adresse')}<input name="url" type="url" autocomplete="off" placeholder={data.meldung.url ? t('hinterlegt') : 'https://ntfy.sh/…'} /></label>
			</div>
			<div class="reihe"><button class="knopf voll">{t('Speichern und testen')}</button>{#if data.meldung.url}<button class="knopf" name="weg" value="1">{t('Ausschalten')}</button>{/if}</div>
		</form>
	</section>

	{#if data.studio}
		<section class="karte">
			<h2>{t('Bambu Studio auf diesem PC')}</h2>
			<form method="POST" action="?/studio" use:enhance={() => ({ update }) => update({ reset: false })}>
				<label class="haken"><input type="checkbox" name="an" checked={data.studio.an} onchange={(e) => e.currentTarget.form?.requestSubmit()} /><span>{t('Gespeicherte Projekte übernehmen und nach dem Slicen prüfen, ob das Filament reicht. Die Dateien bleiben auf diesem PC.')}</span></label>
			</form>
		</section>
	{/if}

	<section class="karte">
		<h2>{t('Sprache und Region')}</h2>
		<!-- Ohne enhance: Die Sprache gilt erst nach dem Neuladen überall. -->
		<form method="POST" action="?/region"><Regionfelder region={data.region} /><button class="knopf voll">{t('Speichern')}</button></form>
	</section>

	<section class="karte">
		<h2>{t('Adresse für Sticker')}</h2>
		<p>{t('Auf den NFC-Stickern steht eine Adresse, die dein Handy öffnet. Leer heißt: die, mit der du Spulenwerk gerade aufrufst. „localhost“ geht nur auf diesem Rechner, trag dann besser die Adresse im Heimnetz ein.')}</p>
		<form class="reihe" method="POST" action="?/adresse" use:enhance={() => ({ update }) => update({ reset: false })}><label>{t('Adresse')}<input name="adresse" type="url" autocomplete="off" placeholder="http://192.168.1.20:5180" value={data.adresse} /></label><button class="knopf voll">{t('Speichern')}</button></form>
	</section>

	<section class="karte" id="station">
		<h2>{t('Spulenstation')}</h2>
		<p>{t('Ein kleiner Bildschirm mit NFC-Leser neben dem Drucker: Spule anhalten, Fach antippen, fertig. Zum Selberbauen, mit Gehäuse aus dem 3D-Drucker.')} <a href="https://spulenwerk.github.io/{data.region.sprache === 'de' ? 'de/' : ''}station/" target="_blank" rel="noreferrer">{t('Bauanleitung und Installation')}</a></p>
		{#each data.station.alle as x, i (x.id)}
			<form class="station" method="POST" action="?/stationWeg" use:enhance={los}>
				<input type="hidden" name="id" value={x.id} />
				<span><strong>{t('Station {0}', i + 1)}</strong><br /><span class="leise">{t('zuletzt gesehen {0}', datum(new Date(x.gesehen_at).toISOString()))}{x.version ? `, ${t('Firmware {0}', x.version)}` : ''}</span></span>
				<button class="knopf">{t('Entfernen')}</button>
			</form>
		{/each}
		{#if data.station.code}
			<div class="koppeln" role="status">
				<p>{t('Trag das auf der Einrichtungsseite der Station ein. Der Code gilt zehn Minuten.')}</p>
				<dl><dt>{t('Adresse')}</dt><dd>{data.station.adresse || t('die IP-Adresse dieses Rechners im Heimnetz, dahinter :5180')}</dd><dt>{t('Kopplungscode')}</dt><dd class="code">{data.station.code.code.slice(0, 3)} {data.station.code.code.slice(3)}</dd></dl>
			</div>
			<form method="POST" action="?/kopplungZu" use:enhance={los}><button class="knopf">{t('Abbrechen')}</button></form>
		{:else}
			<form method="POST" action="?/koppeln" use:enhance={los}><button class="knopf voll">{t('Station koppeln')}</button></form>
		{/if}
	</section>

	<section class="karte">
		<h2>{t('Fragen an dein Lager')}</h2>
		<p>{t('Mit einem eigenen OpenAI-Schlüssel beantwortet eine KI Fragen zu deinem Bestand. Dafür gehen Spulenliste, letzte Drucke und Projektnamen an OpenAI, und OpenAI rechnet mit dir ab.')}</p>
		<form method="POST" action="?/openai" use:enhance={los}>
			<div class="reihe"><label>{t('OpenAI-Schlüssel')}<input name="key" type="password" autocomplete="off" placeholder={data.openai.da ? t('hinterlegt') : 'sk-…'} /></label><label>{t('Modell')}<input name="modell" autocomplete="off" placeholder={data.openai.standard} value={data.openai.modell} /></label></div>
			<div class="reihe"><button class="knopf voll">{t('Speichern')}</button>{#if data.openai.da}<button class="knopf" name="weg" value="1">{t('Entfernen')}</button>{/if}</div>
		</form>
	</section>

	{#if !data.ohne}
		<section class="karte">
			<h2>{t('Passwort ändern')}</h2>
			<form method="POST" action="?/passwort" use:enhance={los}>
				<input class="unsichtbar" name="username" value="spulenwerk" autocomplete="username" tabindex="-1" aria-hidden="true" readonly />
				<div class="reihe"><label>{t('Bisher')}<input type="password" name="alt" autocomplete="current-password" required /></label><label>{t('Neu')}<input type="password" name="passwort" autocomplete="new-password" minlength="8" required /></label><label>{t('Noch einmal')}<input type="password" name="nochmal" autocomplete="new-password" minlength="8" required /></label></div>
				<button class="knopf voll">{t('Passwort ändern')}</button>
			</form>
		</section>
	{/if}

	<section class="karte">
		<h2>{t('Deine Daten')}</h2>
		<p>{t('Alles liegt in diesem Ordner:')} <code>{data.daten}</code>{t('. Für eine vollständige Sicherung beendest du Spulenwerk und kopierst ihn.')}</p>
		<a class="knopf" href="/export.json" download>{t('Daten als JSON laden')}</a>
	</section>
</div>

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; } h2 { font-size: 1.5rem; margin-bottom: 10px; }
	.raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr)); gap: 18px; align-items: start; margin-top: 18px; }
	.karte p { margin: 0 0 14px; max-width: 65ch; } .karte p:last-child { margin: 14px 0 0; } form:not(.reihe) { display: grid; gap: 14px; } form > .knopf { justify-self: start; } code { overflow-wrap: anywhere; }
	.station { display: flex !important; justify-content: space-between; align-items: center; gap: 14px; padding: 10px 0; border-top: 1px solid var(--linie); margin-bottom: 14px; }
	.koppeln { background: var(--wand); border-radius: 5px; padding: 14px; margin-bottom: 14px; } dl { margin: 0; display: grid; gap: 2px; } dt { font-weight: 600; margin-top: 8px; } dd { margin: 0; overflow-wrap: anywhere; } .code { font: 600 2.6rem/1.1 'Barlow Condensed', sans-serif; letter-spacing: .06em; }
	.haken { display: flex; gap: 12px; align-items: start; font-weight: 400; font-size: 1rem; } .haken input { flex: none; width: 22px; height: 22px; margin: 1px 0 0; accent-color: var(--tinte); }
</style>
