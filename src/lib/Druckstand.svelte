<script lang="ts">
	import { dauer, gr, type Druck, type Werte } from './typen.ts';
	import type { Pause } from './server/pause.ts';
	import { t } from './sprache.ts';
	let { druck, stand, pause }: { druck: Druck | null; pause: Pause | null; stand: { eingerichtet: boolean; verbunden: boolean; zustand: string; restMin: number; werte: Werte | null; fehler: string[] } } = $props();
	const g = $derived(druck?.filamente.reduce((n, f) => n + f.g, 0) ?? 0);
	const w = (n: number | null, e: string) => (n === null ? '–' : `${Math.round(n)} ${e}`);
</script>

{#if !stand.eingerichtet}<p>{t('Noch kein Drucker eingerichtet.')} <a href="/einstellungen">{t('Jetzt verbinden')}</a></p>
{:else if !stand.verbunden}<p>{t('Der Drucker ist nicht erreichbar, vermutlich aus. Gezeigt wird der letzte bekannte Stand.')}</p>
{:else if druck}
	<p><strong>{druck.name}</strong> {stand.zustand === 'PAUSE' ? t('ist pausiert') : t('druckt')}, <span class="zahl">{druck.prozent} %{stand.restMin ? t(', noch {0}', dauer(stand.restMin)) : ''}{g ? `, ${gr(g, 2)}` : ''}</span></p>
	<progress max="100" value={druck.prozent} aria-label={t('Fortschritt')}></progress>
	{#if pause?.art === 'kommt'}<p><strong>{pause.titel}</strong>, <span class="zahl">{pause.text}</span></p>
	{:else if pause?.text}<p class="halt" role="alert"><strong>{pause.titel}</strong><br />{pause.text}</p>{/if}
	{#if druck.hinweis}<p class="leise">{druck.hinweis}</p>{/if}
{:else}<p>{t('Der Drucker ist bereit.')}</p>{/if}
{#if stand.fehler.length}<p class="fehler" role="alert">{t('Der Drucker meldet:')} {stand.fehler.join(', ')}{t('. Den Code kannst du im')} <a href="https://wiki.bambulab.com/en/hms/home">{t('Bambu-Wiki')}</a> {t('nachschlagen.')}</p>{/if}
{#if stand.werte && stand.verbunden}<p class="leise zahl">{t('Düse')} {w(stand.werte.duese, '°C')}{t(', Bett')} {w(stand.werte.bett, '°C')}{t(', Kammer')} {w(stand.werte.kammer, '°C')}{t('. AMS')} {w(stand.werte.feuchte, t('% Feuchte'))}, {w(stand.werte.amsTemp, '°C')}{(stand.werte.feuchte ?? 0) > 50 ? t('. Das ist feucht, prüf das Trockenmittel') : ''}.</p>{/if}

<style>
	p { margin: 0 0 12px; }
	.halt { padding: 12px 14px; border: 2px solid var(--tinte); border-radius: 5px; }
	progress { display: block; width: 100%; height: 10px; margin-bottom: 16px; appearance: none; border: 0; border-radius: 99px; overflow: hidden; background: var(--linie); }
	progress::-webkit-progress-bar { background: var(--linie); } progress::-webkit-progress-value { background: var(--tinte); } progress::-moz-progress-bar { background: var(--tinte); }
</style>
