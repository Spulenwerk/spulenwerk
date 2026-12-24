<script lang="ts">
	import type { Figur } from './typen.ts';
	import { feld, waehrung, t } from './sprache.ts';
	let { f = null }: { f?: Figur | null } = $props();
	const z = (n: number | null | undefined, teil = 1) => (n ? feld(Math.round((n / teil) * 100) / 100) : '');
</script>

<div class="reihe"><label style="flex: 0 1 90px">{t('Nummer')}<input name="nummer" maxlength="10" placeholder="001" value={f?.nummer ?? ''} /></label><label style="flex: 3 1 200px">{t('Name')}<input name="name" required maxlength="80" value={f?.name ?? ''} /></label><label>{t('Verkaufspreis (')}{waehrung()})<input name="preis" inputmode="decimal" value={z(f?.preis_cents, 100)} /></label></div>
<div class="reihe"><label>{t('Deine Arbeit je Stück in Minuten')}<input name="arbeit" inputmode="decimal" value={z(f?.arbeit_min)} /></label><label>{t('Zubehör und Verpackung je Stück (')}{waehrung()})<input name="extra" inputmode="decimal" value={z(f?.extra_cents, 100)} /></label></div>
<p class="leise">{t('Noch nicht gedruckt? Dann trag ein, was Bambu Studio für ein Stück anzeigt. Sobald echte Drucke zugeordnet sind, zählen nur noch die.')}</p>
<div class="reihe"><label>{t('Filament in g')}<input name="plan_g" inputmode="decimal" value={z(f?.plan_g)} /></label><label>{t('Druckzeit, Stunden')}<input name="plan_h" inputmode="numeric" value={f?.plan_min ? Math.floor(f.plan_min / 60) || '' : ''} /></label><label>{t('Minuten')}<input name="plan_min" inputmode="numeric" value={f?.plan_min ? Math.round(f.plan_min % 60) : ''} /></label></div>

<style>
	.reihe { margin-bottom: 14px; } p { margin: 20px 0 10px; max-width: 65ch; }
</style>
