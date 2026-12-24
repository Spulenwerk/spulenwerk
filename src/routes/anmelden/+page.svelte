<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/sprache.ts';
	let { form } = $props();
	const weiter = $derived(page.url.searchParams.get('weiter'));
</script>

<svelte:head><title>{t('Anmelden')} · Spulenwerk</title></svelte:head>
<h1>{t('Anmelden')}</h1>
<form class="karte" method="POST" action="?/anmelden{weiter ? `&weiter=${encodeURIComponent(weiter)}` : ''}">
	{#if form?.fehler}<p class="fehler" role="alert">{form.fehler}</p>{/if}
	<input class="unsichtbar" name="username" value="spulenwerk" autocomplete="username" tabindex="-1" aria-hidden="true" readonly />
	<!-- svelte-ignore a11y_autofocus -->
	<label>{t('Passwort')}<input type="password" name="passwort" autocomplete="current-password" required autofocus /></label>
	<button class="knopf voll">{t('Anmelden')}</button>
</form>

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8vh 0 18px; } form { display: grid; gap: 18px; max-width: 420px; } .knopf { justify-self: start; } p { margin: 0; }
</style>
