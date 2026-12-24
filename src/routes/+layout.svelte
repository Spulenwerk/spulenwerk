<script lang="ts">
	import '@fontsource/barlow/400.css';
	import '@fontsource/barlow/500.css';
	import '@fontsource/barlow-condensed/500.css';
	import '@fontsource/barlow-condensed/600.css';
	import '../app.css';
	import { page } from '$app/state';
	import { setzeRegion, t } from '#lib/sprache.ts';
	let { data, children } = $props();
	// Vor allem anderen, denn danach übersetzen alle Seiten damit.
	// svelte-ignore state_referenced_locally
	setzeRegion(data.region);
	const quellcode = __QUELLCODE__, version = __VERSION__;
	const bereiche = $derived([['/live', t('Live')], ['/drucker', t('Drucker')], ['/geplant', t('Geplant')], ['/drucke', t('Drucke')], ['/produkte', t('Produkte')], ['/projekte', t('Projekte')], ['/statistik', t('Statistik')], ['/wartung', t('Wartung')], ...(data.fragen ? [['/frag', t('Fragen')]] : [])]);
</script>

<div class="seite">
	<header>
		<a class="marke" href="/">Spulenwerk</a>
		{#if data.innen}<nav aria-label={t('Bereiche')}>{#each bereiche as [w, n] (w)}<a href={w} aria-current={page.url.pathname === w || page.url.pathname.startsWith(w + '/') ? 'page' : undefined}>{n}{#if w === '/wartung' && page.data.faellig}<span class="zahl punkt" title={t('fällig')}>{page.data.faellig}</span>{/if}</a>{/each}</nav>
		<a class="knopf voll" href="/neu">{t('Spule erfassen')}</a>{/if}
	</header>
	<main>{@render children()}</main>
	<footer class="leise">
		{#if data.innen}<a href="/einstellungen">{t('Einstellungen')}</a>{#if !data.ohne}<form method="POST" action="/anmelden?/abmelden"><button>{t('Abmelden')}</button></form>{/if}{/if}
		<span>{t('Filamentdaten:')} <a href="https://openfilamentdatabase.org">{t('Open Filament Database')}</a></span>
		<span>Spulenwerk {version}{#if quellcode}, <a href={quellcode}>{t('Quellcode')}</a>{/if}</span>
	</footer>
</div>

<style>
	header { display: flex; justify-content: space-between; align-items: center; padding: 18px 0; }
	header { flex-wrap: wrap; gap: 12px 24px; }
	nav { display: flex; gap: 4px 20px; flex: 1; justify-content: end; }
	nav a { font: 500 1.15rem/1 var(--cond); text-decoration: none; padding: 12px 0; white-space: nowrap; border-bottom: 3px solid transparent; } nav a:hover, nav a[aria-current] { border-color: var(--tinte); }
	.punkt { display: inline-grid; place-items: center; min-width: 20px; height: 20px; margin-left: 6px; border-radius: 10px; background: var(--tinte); color: var(--karte); font-size: .9rem; }
	@media (max-width: 760px) { nav { order: 3; flex: 1 0 100%; justify-content: start; flex-wrap: wrap; gap: 0 16px; } nav a { font-size: 1rem; } }
	.marke { font: 600 1.5rem/1 var(--cond); text-decoration: none; }
	footer { margin-top: 64px; font-size: .9rem; display: flex; flex-wrap: wrap; gap: 8px 24px; } footer form { display: contents; } footer button { border: 0; padding: 0; background: none; color: inherit; text-decoration: underline; cursor: pointer; }
</style>
