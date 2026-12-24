/**
 * Läuft Spulenwerk auf demselben Windows-PC wie Bambu Studio, schaut es dort selbst nach:
 * 1. Zuletzt geöffnete Projekte werden übernommen, sobald sie gespeichert sind.
 * 2. Frisch geslicte Platten werden gelesen, dafür gibt es vor dem Druck den Check und eine Windows-Meldung.
 * Gelesen werden nur diese Dateien, verändert wird nichts.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { MAX } from './dateien.ts';
import { einstellung, setze } from './einstellungen.ts';
import { projektAblegen } from './projekte.ts';
import { sliceLesen, sliceMeldung, sliceMerken } from './slices.ts';
import { t } from '../sprache.ts';

const CONF = process.env.SPULENWERK_STUDIO_CONF ?? (process.platform === 'win32' ? path.join(process.env.APPDATA ?? '', 'BambuStudio', 'BambuStudio.conf') : '');
const SLICES = process.env.SPULENWERK_STUDIO_TEMP ?? path.join(os.tmpdir(), 'bamboo_model');
/** Gibt es Bambu Studio auf diesem Rechner? */
export const studioDa = () => !!CONF && fs.existsSync(CONF);
export const studioAn = () => einstellung('studio') === '1' && studioDa();

const liste = (o: string) => { try { return fs.readdirSync(o); } catch { return []; } };
const stat = (f: string) => { try { return fs.statSync(f); } catch { return null; } };
const marke = (s: fs.Stats) => `${Math.round(s.mtimeMs)}/${s.size}`;

/** Pfade aus „zuletzt geöffnet“. Am Ende der Datei hängt eine Prüfsumme als Kommentar. */
export function zuletztGeoeffnet(roh: string): string[] {
	try {
		const p = (JSON.parse(roh.replace(/^#.*$/gm, '')) as { recent_projects?: Record<string, unknown> }).recent_projects ?? {};
		return Object.values(p).filter((x): x is string => typeof x === 'string' && /\.3mf$/i.test(x));
	} catch { return []; }
}
export function projekteHolen(jetzt = Date.now()) {
	let roh: string;
	try { roh = fs.readFileSync(CONF, 'utf8'); } catch { return; }
	const alt = JSON.parse(einstellung('studio_marken') ?? '{}') as Record<string, string>, neu: Record<string, string> = {};
	for (const p of zuletztGeoeffnet(roh)) {
		const s = stat(p);
		if (!s) continue;
		const m = marke(s);
		// Bis 20 s nach der letzten Änderung schreibt Bambu Studio vielleicht noch.
		if (alt[p] === m || jetzt - s.mtimeMs < 20_000) { if (alt[p]) neu[p] = alt[p]; continue; }
		neu[p] = m;
		if (s.size > MAX) { console.log(t('Projekt zu groß, übersprungen: {0}', path.basename(p))); continue; }
		try { projektAblegen({ datei: path.win32.basename(p), pfad: p, quelle: 'studio', buf: fs.readFileSync(p) }); console.log(t('Projekt übernommen: {0}', path.win32.basename(p))); }
		catch (e) { console.error(t('Projekt {0}: {1}', path.win32.basename(p), e instanceof Error ? e.message : t('Fehler'))); }
	}
	const s = JSON.stringify(neu);
	if (s !== JSON.stringify(alt)) setze('studio_marken', s);
}

/** Bambu Studio legt den G-Code unter bamboo_model\<Tag>\<Zeit>#<Prozess>#<Nr>\Metadata\.<Prozess>.<laufende Nr>.gcode ab. */
export function geslicte(jetzt = Date.now()) {
	const raus: { datei: string; pid: string; marke: string; at: number }[] = [];
	for (const tag of liste(SLICES)) for (const lauf of liste(path.join(SLICES, tag))) {
		const pid = /#(\d+)#/.exec(lauf)?.[1];
		if (!pid) continue;
		const o = path.join(SLICES, tag, lauf, 'Metadata');
		for (const f of liste(o)) {
			if (!new RegExp(`^\\.${pid}\\..*\\.gcode$`).test(f)) continue;
			const s = stat(path.join(o, f));
			if (s && s.size > 1000 && jetzt - s.mtimeMs < 900_000) raus.push({ datei: path.join(o, f), pid, marke: marke(s), at: s.mtimeMs });
		}
	}
	return raus.sort((a, b) => a.at - b.at);
}
/** Den Projektnamen kennt nur der Fenstertitel: „* Vase - BambuStudio 2.4“. */
export const nameAusTitel = (s: string) => s.replace(/^\*\s*/, '').replace(/\s+-\s+Bambu ?Studio.*$/i, '').trim();
const fenster = (pid: string) => new Promise<string>((fertig) => {
	if (process.platform !== 'win32') return fertig(process.env.SPULENWERK_STUDIO_TITEL ?? '');
	execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;(Get-Process -Id ${Number(pid)}).MainWindowTitle`], { windowsHide: true, timeout: 15_000 }, (e, aus) => fertig(e ? '' : aus));
});
/** Die Windows-Meldung zeigt der Starter im Infobereich; er liest unsere Ausgabe mit. */
const pcMeldung = (titel: string, text: string) => { if (titel && process.env.SPULENWERK_TRAY) console.log(`@MELDUNG\t${titel}\t${text.replace(/\s*\n\s*/g, ' ')}`); };

const gesehen = new Map<string, string>(), erledigt = new Map<string, string>();
export async function slicesHolen(still = false) {
	for (const g of geslicte()) {
		// Erst lesen, wenn sich die Datei seit dem letzten Blick nicht mehr verändert hat.
		if (erledigt.get(g.datei) === g.marke) continue;
		if (gesehen.get(g.datei) !== g.marke) { gesehen.set(g.datei, g.marke); if (!still) continue; }
		erledigt.set(g.datei, g.marke);
		try {
			const { hash, p } = await sliceLesen(g.datei), m = sliceMeldung(sliceMerken(hash, nameAusTitel(await fenster(g.pid)), p, new Date(g.at).toISOString()));
			if (!still) pcMeldung(m.titel, m.text);
		} catch (e) { console.error(t('Geslicte Platte: {0}', e instanceof Error ? e.message : t('Fehler'))); }
	}
	for (const k of erledigt.keys()) if (!fs.existsSync(k)) { erledigt.delete(k); gesehen.delete(k); }
}

export function studioBeobachten() {
	if (!CONF) return;
	let n = 0, laeuft = false;
	const takt = setInterval(async () => {
		if (laeuft || !studioAn()) return;
		laeuft = true;
		try { if (n % 20 === 0) projekteHolen(); await slicesHolen(n === 0); } catch (e) { console.error(t('Bambu Studio:'), e instanceof Error ? e.message : t('Fehler')); }
		n++; laeuft = false;
	}, 3000);
	process.once('sveltekit:shutdown', () => clearInterval(takt));
}
