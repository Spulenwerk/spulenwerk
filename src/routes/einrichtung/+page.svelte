<script lang="ts">
	import Druckerfelder from '#lib/Druckerfelder.svelte';
	import Regionfelder from '#lib/Regionfelder.svelte';
	import { t } from '#lib/sprache.ts';
	let { data, form } = $props();
	let wechsel: HTMLFormElement, neu = $state('');
</script>

<svelte:head><title>{t('Einrichtung')} · Spulenwerk</title></svelte:head>
<h1>{data.schonmal ? t('Neues Passwort festlegen') : t('Willkommen bei Spulenwerk')}</h1>
<p class="vor">{data.schonmal ? t('Deine Spulen und Drucke sind alle noch da.') : t('Drei kurze Angaben, dann kannst du deine erste Spule erfassen. Alles lässt sich später in den Einstellungen ändern.')}</p>

<form bind:this={wechsel} method="POST" action="?/sprache" hidden><input type="hidden" name="sprache" value={neu} /></form>
<form method="POST" action="?/fertig">
	{#if form?.fehler}<p class="fehler" role="alert">{form.fehler}</p>{/if}
	<section class="karte">
		<h2>{t('Sprache und Region')}</h2>
		<Regionfelder region={data.region} eigene sprache={(s) => { neu = s; setTimeout(() => wechsel.requestSubmit()); }} />
	</section>
	{#if !data.ohne}
		<section class="karte">
			<h2>{t('Passwort')}</h2>
			<p>{t('Damit meldest du dich an jedem Gerät an. Merk es dir gut, es lässt sich nur auf diesem Rechner selbst zurücksetzen.')}</p>
			<input class="unsichtbar" name="username" value="spulenwerk" autocomplete="username" tabindex="-1" aria-hidden="true" readonly />
			<div class="reihe"><label>{t('Passwort')}<input type="password" name="passwort" autocomplete="new-password" minlength="8" required /></label><label>{t('Noch einmal')}<input type="password" name="nochmal" autocomplete="new-password" minlength="8" required /></label></div>
		</section>
	{/if}
	<section class="karte">
		<h2>{t('Drucker')} <span class="leise">{t('(kann warten)')}</span></h2>
		<p>{data.schonmal ? t('Leer lassen, dann bleibt alles, wie es war.') : t('Mit Bambu-Drucker bucht Spulenwerk den Verbrauch nach jedem Druck selbst ab. Ohne geht es auch, dann trägst du ihn von Hand ein.')}</p>
		<Druckerfelder ip={form?.ip} sn={form?.sn} />
	</section>
	{#if data.studio}
		<section class="karte">
			<h2>{t('Bambu Studio auf diesem PC')}</h2>
			<input type="hidden" name="mit_studio" value="1" />
			<label class="haken"><input type="checkbox" name="studio" checked /><span>{t('Gespeicherte Projekte übernehmen und nach dem Slicen prüfen, ob das Filament reicht. Die Dateien bleiben auf diesem PC.')}</span></label>
		</section>
	{/if}
	<button class="knopf voll">{t('Loslegen')}</button>
</form>

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 10px; } h2 { font-size: 1.5rem; margin-bottom: 10px; } .vor { max-width: 65ch; margin: 0 0 22px; }
	form { display: grid; gap: 18px; max-width: 860px; } form[hidden] { display: none; } .karte p { margin: 0 0 12px; max-width: 65ch; } p.fehler { margin: 0; }
	.haken { display: flex; gap: 12px; align-items: start; font-weight: 400; font-size: 1rem; max-width: 65ch; } .haken input { flex: none; width: 22px; height: 22px; margin: 1px 0 0; accent-color: var(--tinte); }
	form > .knopf { justify-self: start; min-height: 54px; padding: 8px 32px; font-size: 1.25rem; }
</style>
