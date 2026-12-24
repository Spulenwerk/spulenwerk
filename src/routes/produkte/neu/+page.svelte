<script lang="ts">
	import { enhance } from '$app/forms';
	import Figurfelder from '#lib/Figurfelder.svelte';
	import { t } from '#lib/sprache.ts';
	let { form } = $props();
</script>

<svelte:head><title>{t('Produkt anlegen')} · Spulenwerk</title></svelte:head>
<p><a href="/produkte">{t('Alle Produkte')}</a></p>
<h1>{t('Produkt anlegen')}</h1>
<form class="karte" method="POST" use:enhance>
	{#if form?.fehler}<p class="fehler" role="alert">{form.fehler}</p>{/if}
	<Figurfelder />
	<button class="knopf voll">{t('Produkt anlegen')}</button>
</form>

<style>
	h1 { font-size: clamp(2rem, 5vw, 3.2rem); margin-bottom: 18px; } form { max-width: 760px; }
</style>
