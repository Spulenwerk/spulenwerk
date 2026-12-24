<script lang="ts">
	import { t } from './sprache.ts';
	/** Zugangsdaten des Druckers, für Einrichtung und Einstellungen. Der hinterlegte Code wird nie angezeigt. */
	let { ip = '', sn = '', code = false }: { ip?: string; sn?: string; code?: boolean } = $props();
</script>

<div class="reihe">
	<label>{t('IP-Adresse')}<input name="ip" autocomplete="off" placeholder="192.168.1.50" value={ip} /></label>
	<label>{t('Seriennummer')}<input name="sn" autocomplete="off" autocapitalize="characters" value={sn} /></label>
	<label>{t('Zugangscode')}<input name="code" type="password" autocomplete="off" placeholder={code ? t('hinterlegt') : ''} /></label>
</div>
<p class="leise">{t('IP-Adresse und Zugangscode stehen am Drucker in den Netzwerkeinstellungen, die Seriennummer in den Geräteangaben oder in Bambu Studio. Spulenwerk hört nur zu und steuert den Drucker nicht.')}</p>

<style>
	p { margin: 10px 0 0; max-width: 65ch; }
</style>
