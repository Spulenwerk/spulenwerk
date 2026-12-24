/** Drucke, die ohne Cloud beginnen, bringen keine Datei mit. Hier wird dieselbe Platte unter früheren Drucken, Projekten und Slices gesucht. */
import fs from 'node:fs';
import { db } from './db.ts';
import { leseGramm, leseMinuten, type Filament } from './bambu.ts';
import { pfadVon } from './dateien.ts';
import { lesePlatte } from './pause.ts';
import { slices } from './slices.ts';
import { unzipSync } from 'fflate';

export type Vorlage = { fil: Filament[]; min: number | null; pausen: number[]; schichten: number; datei: string | null; bild?: Uint8Array; vom: string };
/** Der Drucker schreibt „NFC keychain“, die Datei heißt „NFC_Keychain“. */
export const norm = (s: string) => s.toLowerCase().replace(/\.(gcode\.)?3mf$/, '').replace(/[^\p{L}\p{N}]+/gu, '');

const nah = (plan: number | null, rest: number | null) => plan === null || rest === null || Math.abs(plan - rest) <= Math.max(5, plan * 0.1);
type Kandidat = { datei: string; started_at: string };

/** rest: gemeldete Restzeit in Minuten, nur am Anfang des Drucks aussagekräftig, sonst null. */
export async function findeVorlage(name: string, schichten: number, rest: number | null, nicht: number, plattenNr = 1): Promise<Vorlage | null> {
	const n = norm(name);
	if (!n || !schichten) return null;
	const alt = (db.prepare(`SELECT name, datei, started_at FROM prints WHERE datei IS NOT NULL AND id <> ?
		UNION ALL SELECT name, hash, geaendert_at FROM projekte ORDER BY started_at DESC LIMIT 400`).all(nicht) as (Kandidat & { name: string })[]).filter((p) => norm(p.name) === n).slice(0, 5);
	const s = slices().find((x) => norm(x.name) === n && x.schichten === schichten && nah(x.plan_min, rest));
	for (const p of alt) {
		if (s && s.at > p.started_at) break; // das Slice ist neuer als alle weiteren Drucke
		try {
			const buf = fs.readFileSync(pfadVon(p.datei)), l = await lesePlatte(buf, plattenNr);
			if (l.schichten !== schichten) continue;
			const info = 'Metadata/slice_info.config', png = `Metadata/plate_${plattenNr}.png`;
			const zip = unzipSync(buf, { filter: (f) => (f.name === info || f.name === png) && f.originalSize < 5_000_000 });
			const xml = zip[info] ? Buffer.from(zip[info]).toString('utf8') : '', min = leseMinuten(xml, plattenNr) ?? l.min;
			if (!nah(min, rest)) continue;
			const fil = leseGramm(xml, plattenNr);
			return { fil: fil.length ? fil : l.fil, min, pausen: l.pausen, schichten, datei: p.datei, bild: zip[png], vom: p.started_at };
		} catch { /* Datei weg oder unlesbar: nächste */ }
	}
	return s ? { fil: s.filamente, min: s.plan_min, pausen: s.pausen, schichten, datei: null, vom: s.at } : null;
}
