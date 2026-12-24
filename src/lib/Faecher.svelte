<script lang="ts">
	/** Was gerade im Drucker steckt. */
	import Spule from './Spule.svelte';
	import { gr, slotName, titel, type Druck, type Slot, type Spule as S } from './typen.ts';
	import { t } from './sprache.ts';
	let { slots, spulen, druck }: { slots: Slot[]; spulen: S[]; druck: Druck | null } = $props();
	const von = (id: number | null) => spulen.find((s) => s.id === id);
	const plan = (x: Slot) => druck?.filamente.filter((f) => f.slot === x.slot).reduce((n, f) => n + f.g, 0) ?? 0;
</script>

<ul>
	{#each slots.filter((x) => x.slot !== 'ext' || x.spool_id) as x (x.slot)}
		{@const s = von(x.spool_id)}
		<li>
			<a href={s ? `/s/${s.code}` : x.uuid ? `/neu?slot=${x.slot}` : '/drucker'}>
				<div class="bild">{#if s}<Spule hexes={s.hexes} anteil={s.rest / s.net_g} />{:else}<div class="loch" style:border-color={x.leer || !x.farbe ? null : x.farbe}></div>{/if}</div>
				<span class="text">
					<span class="leise">{slotName(x.slot)}</span>
					{#if s}
						<strong>{s.color}</strong><span class="leise">{titel(s)}</span>
						<span class="zahl">{s.basis === 'geschaetzt' ? t(t('ca. ')) : ''}{s.rest} g</span>
						{#if plan(x)}<span class="leise zahl">{t('Dieser Druck:')} {gr(plan(x), 2)}</span>{/if}
						{#if plan(x) > s.rest}<em>{t('Reicht evtl. nicht')}</em>{/if}
					{:else if x.leer}<strong>{t('Leer')}</strong>
					{:else}<strong>{x.uuid ? t('Neue Bambu-Spule') : t('Welche Spule?')}</strong><span class="leise">{x.uuid ? t('{0}, antippen zum Erfassen', x.sorte || x.typ) : x.typ || t('Unbekannt')}</span>{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 14px 20px; }
	a { display: flex; gap: 14px; align-items: center; text-decoration: none; min-height: 84px; }
	.bild { flex: 0 0 78px; } .text { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
	.text .leise { font-size: .86rem; }
	.loch { aspect-ratio: 1; border-radius: 50%; border: 9px dashed var(--linie); }
	strong { font: 600 1.2rem/1.1 var(--cond); overflow-wrap: anywhere; }
	em { align-self: start; font-style: normal; font-weight: 500; background: var(--tinte); color: var(--karte); padding: 1px 7px; border-radius: 3px; }
</style>
