<script lang="ts">
	import { enhance } from '$app/forms';
	import { t } from '#lib/sprache.ts';
	let { data } = $props();
	let chat = $state<{ frage: string; antwort: string }[]>([]);
	let frage = $state(''), laeuft = $state(false), fehler = $state('');
	let formular = $state<HTMLFormElement>();
	const ideen = [t('Welches Rot reicht noch für 200 g?'), t('Was sollte ich nachkaufen?'), t('Was habe ich diesen Monat verdruckt?'), t('Was muss am Drucker gewartet werden?')];
	/** Vierstellige Spulen-Codes werden zu Links. */
	const teile = (t: string) => t.split(/\b([2-9A-Z]{4})\b/);
</script>

<svelte:head><title>{t('Fragen')} · Spulenwerk</title></svelte:head>
<h1>{t('Frag dein Lager')}</h1>
{#if !data.bereit}
	<p class="fehler">{t('Hier fehlt noch dein OpenAI-Schlüssel.')} <a href="/einstellungen">{t('In den Einstellungen eintragen')}</a></p>
{:else}
	<div class="chat" aria-live="polite">
		{#each chat as w, i (i)}
			<p class="frage">{w.frage}</p>
			<p class="antwort karte">{#each teile(w.antwort) as t, k (k)}{#if k % 2 && data.codes.includes(t)}<a href="/s/{t}">{t}</a>{:else}{t}{/if}{/each}</p>
		{/each}
		{#if laeuft}<p class="leise">{t('Denkt nach …')}</p>{/if}
		{#if fehler}<p class="fehler" role="alert">{fehler}</p>{/if}
	</div>
	{#if !chat.length}<div class="chips">{#each ideen as t (t)}<button class="chip" disabled={laeuft} onclick={() => { frage = t; setTimeout(() => formular?.requestSubmit()); }}>{t}</button>{/each}</div>{/if}
	<form class="reihe" method="POST" bind:this={formular} use:enhance={({ cancel }) => {
		if (laeuft) return cancel();
		laeuft = true; fehler = '';
		return async ({ result }) => {
			laeuft = false;
			if (result.type === 'success') { chat.push(result.data as { frage: string; antwort: string }); frage = ''; }
			else fehler = result.type === 'failure' ? String(result.data?.fehler) : t('Der Server antwortet nicht. Versuch es gleich noch mal.');
		};
	}}>
		<input type="hidden" name="verlauf" value={JSON.stringify(chat.slice(-4))} />
		<label style="flex: 1 1 240px">{t('Deine Frage')}<input name="frage" autocomplete="off" maxlength="500" bind:value={frage} /></label>
		<button class="knopf voll" disabled={laeuft}>{t('Fragen')}</button>
	</form>
	<p class="leise klein">{t('Zum Beantworten gehen deine Spulenliste, die letzten Drucke, Projektnamen, Verbrauch und Wartungsstand an OpenAI. Dateien und Bilder bleiben hier.')}</p>
{/if}

<style>
	h1 { font-size: clamp(2.1rem, 6vw, 4rem); margin: 8px 0 18px; }
	.chat, form, .chips, .klein { max-width: 720px; } .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; } .chip { white-space: normal; }
	.frage { font: 600 1.3rem/1.2 var(--cond); margin: 18px 0 8px; } .antwort { margin: 0 0 18px; white-space: pre-wrap; overflow-wrap: anywhere; } .klein { font-size: .88rem; }
</style>
