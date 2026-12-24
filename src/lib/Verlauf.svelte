<script lang="ts">
	/** Eine Messreihe als Linie. Bewusst ein Diagramm je Größe, so bleibt es ohne Farbcode lesbar. */
	import { lokal, n, region, t } from './sprache.ts';
	let { name, einheit, punkte }: { name: string; einheit: string; punkte: { t: number; v: number | null }[] } = $props();
	const B = 600, H = 110;
	const da = $derived(punkte.filter((p): p is { t: number; v: number } => p.v !== null));
	const vs = $derived(da.map((p) => p.v));
	const lo = $derived(Math.floor(Math.min(...vs) / 5) * 5), hi = $derived(Math.max(lo + 10, Math.ceil(Math.max(...vs) / 5) * 5));
	const t0 = $derived(punkte[0]?.t ?? 0), t1 = $derived(punkte[punkte.length - 1]?.t ?? 1);
	const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * B;
	const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
	/** Lücken (Drucker aus) unterbrechen die Linie. */
	const luecke = $derived(Math.max(1500, ((t1 - t0) / 300) * 4));
	const pfad = $derived(da.map((p, i) => `${i && p.t - da[i - 1].t < luecke ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''));
	const lang = $derived(t1 - t0 > 2 * 86400);
	const zeit = (t: number) => new Date(t * 1000).toLocaleString(lokal(), { timeZone: region.zone, ...(lang ? { day: 'numeric', month: 'short', hour: '2-digit' } : { hour: '2-digit', minute: '2-digit' }) });
	const z = (v: number) => `${n(v, 1)} ${einheit}`;
	let i = $state<number | null>(null);
	const hier = $derived(i !== null ? da[Math.min(i, da.length - 1)] : null);
	function zeige(e: PointerEvent & { currentTarget: Element }) {
		const r = e.currentTarget.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
		let best = 0;
		da.forEach((p, k) => { if (Math.abs(p.t - t) < Math.abs(da[best].t - t)) best = k; });
		i = best;
	}
	function taste(e: KeyboardEvent) {
		const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
		if (d) { e.preventDefault(); i = Math.min(da.length - 1, Math.max(0, (i ?? da.length - 1) + d)); }
	}
	const tabelle = $derived(da.filter((_, k) => k % Math.ceil(da.length / 24) === 0));
</script>

{#if da.length > 1}
	<figure>
		<figcaption><strong>{name}</strong> <span class="zahl">{hier ? t('{0} um {1}', z(hier.v), zeit(hier.t)) : t('zuletzt {0}', z(da[da.length - 1].v))}</span></figcaption>
		<div class="feld">
			<div class="achse zahl" aria-hidden="true"><span>{hi}</span><span>{lo}</span></div>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div class="plot" role="img" tabindex="0" aria-label={t('{0}: zwischen {1} und {2}', name, z(Math.min(...vs)), z(Math.max(...vs)))} onpointermove={zeige} onpointerdown={zeige} onpointerleave={() => (i = null)} onblur={() => (i = null)} onkeydown={taste}>
				<svg viewBox="0 0 {B} {H}" preserveAspectRatio="none" aria-hidden="true"><path d={pfad} /></svg>
				{#if hier}<i class="kreuz" style:left="{(x(hier.t) / B) * 100}%"></i><i class="punkt" style:left="{(x(hier.t) / B) * 100}%" style:top="{(y(hier.v) / H) * 100}%"></i>{/if}
			</div>
		</div>
		<div class="zeiten leise zahl" aria-hidden="true"><span>{zeit(t0)}</span><span>{zeit(t1)}</span></div>
		<details><summary class="leise">{t('Als Tabelle')}</summary><table><thead><tr><th>{t('Zeit')}</th><th>{name}</th></tr></thead><tbody>{#each tabelle as p (p.t)}<tr><td>{zeit(p.t)}</td><td class="zahl">{z(p.v)}</td></tr>{/each}</tbody></table></details>
	</figure>
{/if}

<style>
	figure { margin: 0; min-width: 0; } figcaption { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; } strong { font: 600 1.15rem/1.2 var(--cond); }
	.feld { display: grid; grid-template-columns: 2.4em 1fr; gap: 6px; }
	.achse { display: flex; flex-direction: column; justify-content: space-between; text-align: right; font-size: .78rem; line-height: 1; color: var(--leise); }
	.plot { position: relative; height: 110px; border-top: 1px solid var(--linie); border-bottom: 1px solid var(--linie); touch-action: pan-y; }
	svg { width: 100%; height: 100%; display: block; overflow: visible; } path { fill: none; stroke: var(--tinte); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
	.kreuz { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--leise); }
	.punkt { position: absolute; width: 10px; height: 10px; margin: -5px; border-radius: 50%; background: var(--tinte); box-shadow: 0 0 0 2px var(--karte); }
	.zeiten { display: flex; justify-content: space-between; padding-left: 3em; font-size: .8rem; margin-top: 4px; }
	summary { cursor: pointer; font-size: .84rem; } table { border-collapse: collapse; font-size: .9rem; } td, th { text-align: left; padding: 3px 16px 3px 0; }
</style>
