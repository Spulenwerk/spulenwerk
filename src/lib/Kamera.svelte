<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from './sprache.ts';
	let nr = $state(0), da = $state(false), versucht = $state(false);
	// Erst nach dem Laden (oder Fehlschlag) das nächste Bild holen, damit sich nichts staut.
	let uhr: ReturnType<typeof setTimeout>;
	const weiter = (ok: boolean) => { da = ok; versucht = true; clearTimeout(uhr); uhr = setTimeout(() => nr++, ok ? 5000 : 30_000); };
	// Erst im Browser anfangen, sonst ist das erste Bild da, bevor jemand auf onload hört.
	$effect(() => { untrack(() => nr++); return () => clearTimeout(uhr); });
</script>

<section class="karte">
	<h2>{t('Kamera')}</h2>
	{#if nr}{#key nr}<img src="/kamera?n={nr}" alt={t('Standbild aus dem Drucker')} hidden={!da && versucht} style="width:100%;height:auto" onload={() => weiter(true)} onerror={() => weiter(false)} />{/key}{/if}
	{#if versucht && !da}<p class="leise">{t('Kein Bild. Ist der Drucker an und „LAN-Liveview“ am Gerät eingeschaltet?')}</p>{/if}
</section>
