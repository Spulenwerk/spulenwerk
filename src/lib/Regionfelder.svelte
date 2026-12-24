<script lang="ts">
	import { WAEHRUNGEN, type Region, t } from './sprache.ts';
	let { region, eigene = false, sprache }: { region: Region; eigene?: boolean; sprache?: (s: string) => void } = $props();
	let zone = $state('');
	// Bei der Einrichtung zählt die Zeitzone des Browsers.
	$effect(() => { zone = eigene ? Intl.DateTimeFormat().resolvedOptions().timeZone : region.zone; });
</script>

<div class="reihe">
	<label>{t('Sprache / Language')}<select name="sprache" value={region.sprache} onchange={(e) => sprache?.(e.currentTarget.value)}><option value="de">Deutsch</option><option value="en">English</option></select></label>
	<label>{t('Währung')}<select name="waehrung" value={region.waehrung}>{#each WAEHRUNGEN as w (w)}<option value={w}>{w}</option>{/each}</select></label>
	<label>{t('Zeitzone')}<input name="zone" bind:value={zone} /></label>
</div>
