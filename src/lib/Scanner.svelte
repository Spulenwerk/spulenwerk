<script lang="ts">
	/** Barcode per Kamera, Foto, Handscanner oder Eintippen. Alles läuft im Browser, kein Bild verlässt das Gerät. */
	import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';
	import { ean } from './ean.ts';
	import { t } from './sprache.ts';
	let { gefunden }: { gefunden: (code: string) => void } = $props();
	let video = $state<HTMLVideoElement>();
	let an = $state(false), hinweis = $state(''), hand = $state('');
	let strom: MediaStream | null = null;

	async function leser() {
		const z = await import('zxing-wasm/reader');
		z.prepareZXingModule({ overrides: { locateFile: (p: string, pre: string) => (p.endsWith('.wasm') ? wasm : pre + p) } });
		return (bild: ImageData | Blob) => z.readBarcodes(bild, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
	}
	function nimm(roh: string): boolean {
		const c = ean(roh);
		if (!c) return false;
		stopp(); hinweis = ''; hand = '';
		navigator.vibrate?.(60);
		gefunden(c);
		return true;
	}
	function stopp() {
		an = false;
		strom?.getTracks().forEach((t) => t.stop());
		strom = null;
	}
	async function start() {
		hinweis = '';
		if (!navigator.mediaDevices?.getUserMedia) return void (hinweis = t('Dieser Browser lässt die Kamera hier nicht zu. Mach ein Foto oder tipp die Nummer ein.'));
		an = true;
		try {
			const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
			if (!an) return s.getTracks().forEach((t) => t.stop());
			strom = s;
			video!.srcObject = s;
			await video!.play();
			const lies = await leser();
			const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!;
			while (an && strom === s) {
				if (video?.videoWidth) {
					c.width = video.videoWidth; c.height = video.videoHeight;
					x.drawImage(video, 0, 0);
					for (const t of await lies(x.getImageData(0, 0, c.width, c.height))) if (nimm(t.text)) return;
				}
				await new Promise((r) => setTimeout(r, 120));
			}
		} catch (e) {
			stopp();
			hinweis = e instanceof DOMException && e.name === 'NotAllowedError' ? t('Die Kamera ist nicht freigegeben. Erlaube sie für diese Seite oder mach ein Foto.') : t('Die Kamera startet nicht. Mach ein Foto oder tipp die Nummer ein.');
		}
	}
	async function foto(e: Event & { currentTarget: HTMLInputElement }) {
		const feld = e.currentTarget, f = feld.files?.[0];
		if (!f) return;
		hinweis = t('Lese das Foto …');
		try {
			const treffer = await (await leser())(f);
			if (!treffer.some((x) => nimm(x.text))) hinweis = t('Auf dem Foto ist kein Barcode zu erkennen. Geh näher ran und achte auf gutes Licht.');
		} catch { hinweis = t('Das Foto ließ sich nicht lesen.'); }
		feld.value = '';
	}
	const tippe = () => { if (hand.trim() && !nimm(hand)) hinweis = t('Diese Nummer stimmt nicht. Es sind die Ziffern unter dem Strichcode, meist 13.'); };
	$effect(() => stopp);
</script>

<div class="scan">
	{#if an}
		<div class="bild"><video bind:this={video} playsinline muted></video><span aria-hidden="true"></span></div>
		<div class="reihe"><p>{t('Halte den Strichcode vom Karton ins Bild.')}</p><button type="button" class="knopf" onclick={stopp}>{t('Abbrechen')}</button></div>
	{:else}
		<div class="reihe">
			<button type="button" class="knopf voll" onclick={start}>{t('Barcode scannen')}</button>
			<label class="knopf">{t('Foto')}<input class="unsichtbar" type="file" accept="image/*" capture="environment" onchange={foto} /></label>
			<label class="hand"><span class="unsichtbar">{t('Barcode-Nummer')}</span><input inputmode="numeric" autocomplete="off" placeholder={t('oder Nummer eintippen')} bind:value={hand} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tippe(); } }} onblur={tippe} /></label>
		</div>
	{/if}
	{#if hinweis}<p class="leise" role="status">{hinweis}</p>{/if}
</div>

<style>
	.scan { display: grid; gap: 12px; } p { margin: 0; flex: 1 1 180px; }
	.reihe { align-items: center; } .hand input { margin: 0 !important; } label.knopf { flex: 0 0 auto; font-size: 1.1rem; }
	.knopf:focus-within { outline: 3px solid var(--tinte); outline-offset: 2px; }
	.bild { position: relative; border-radius: 6px; overflow: hidden; background: #000; max-height: 60vh; }
	video { display: block; width: 100%; max-height: 60vh; object-fit: cover; }
	.bild span { position: absolute; left: 8%; right: 8%; top: 50%; height: 3px; margin-top: -1px; background: #fff; box-shadow: 0 0 0 1px #000; }
</style>
