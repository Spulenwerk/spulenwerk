<script lang="ts">
	import { verlauf } from './farbe.ts';
	let { hexes, anteil, gross = false }: { hexes: string[]; anteil: number; gross?: boolean } = $props();
	// Füllstand als Wickelfläche: Ø² wächst linear mit der Menge, wie bei einer echten Spule.
	const NABE = 36, RAND = 91;
	const d = $derived(Math.sqrt(NABE ** 2 + Math.min(1, Math.max(0, anteil)) * (RAND ** 2 - NABE ** 2)));
</script>

<div class="spule" class:gross aria-hidden="true">
	<div class="wickel" style:width="{d}%" style:background={verlauf(hexes)}></div>
	<div class="nabe"></div>
</div>

<style>
	.spule { container-type: inline-size; position: relative; width: 100%; aspect-ratio: 1; border-radius: 50%; background: var(--flansch); box-shadow: 0 2px 2px rgb(0 0 0 / .18), 0 9px 16px -5px rgb(0 0 0 / .38); }
	.spule > div { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); aspect-ratio: 1; border-radius: 50%; }
	.wickel { transition: width .35s cubic-bezier(.2, .8, .2, 1); box-shadow: 0 0 0 1px rgb(255 255 255 / .13); }
	.wickel::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: repeating-radial-gradient(circle, rgb(0 0 0 / .1) 0 1px, transparent 1px 3.5px); }
	.gross .wickel::after { background: repeating-radial-gradient(circle, rgb(0 0 0 / .1) 0 1.5px, transparent 1.5px 6px); }
	.nabe { width: 34%; background: var(--nabe); border: 3cqw solid var(--flansch); }
</style>
