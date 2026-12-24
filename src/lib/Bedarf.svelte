<script lang="ts">
	/** Welche Filamente eine Platte braucht und ob sie im AMS stecken. */
	import type { Pruefung } from './server/pruefung.ts';
	import { gr, slotName } from './typen.ts';
	import { t } from './sprache.ts';
	let { check }: { check: Pruefung } = $props();
</script>

<ul>
	{#each check.posten as p, i (i)}
		<li class={p.lage}>
			<i style:background={p.farbe || null}></i>
			<span>
				{#if p.lage === 'passt'}<strong>{p.name}</strong><small class="leise">{slotName(p.slot!)}{p.rest !== null ? t(', noch {0} g', p.rest) : ''}</small>
				{:else if p.lage === 'aehnlich'}<strong>{p.name}</strong><small class="leise">{slotName(p.slot!)}{t(', etwas anderer Farbton')}{p.rest !== null ? t(', noch {0} g', p.rest) : ''}</small>
				{:else if p.lage === 'knapp'}<strong>{p.name} {t('reicht nicht')}</strong><small class="leise">{slotName(p.slot!)}{t(', nur noch')} {p.rest} g</small>
				{:else}<strong>{p.farbname} {t('fehlt im AMS')}</strong><small class="leise">{p.typ}</small>{/if}
				{#if p.tipp}<small>{t('Passt:')} <a href="/s/{p.tipp.code}">{p.tipp.name}</a>, <span class="zahl fest">{p.tipp.rest} g</span></small>{/if}
			</span>
			{#if p.g !== null}<span class="zahl menge">{gr(p.g)}</span>{/if}
		</li>
	{/each}
</ul>

<style>
	ul { list-style: none; margin: 0; padding: 0; } li { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid var(--linie); } li:first-child { border-top: 0; }
	li > span:nth-child(2) { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; } strong { font: 600 1.12rem/1.15 var(--cond); }
	i { flex: 0 0 24px; height: 24px; border-radius: 50%; border: 2px solid var(--flansch); } .fehlt i { border-style: dashed; }
	.menge { margin-left: auto; white-space: nowrap; } .fest { white-space: nowrap; }
	.knapp strong, .fehlt strong { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
</style>
