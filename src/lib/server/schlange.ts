/** Was als Nächstes gedruckt werden soll. Oben steht, was mit den Spulen im AMS sofort geht. */
import fs from 'node:fs';
import { unzipSync } from 'fflate';
import { alleSpulen, db } from './db.ts';
import { leseGramm } from './bambu.ts';
import { pfadVon } from './dateien.ts';
import { norm } from './druckdaten.ts';
import { Fehler } from './eingabe.ts';
import { ampel, type Ampel } from './lizenz.ts';
import { projekt } from './projekte.ts';
import { pruefe, type Bedarf, type Pruefung } from './pruefung.ts';
import { slices } from './slices.ts';
import { slots } from './werkstatt.ts';
import { t } from '../sprache.ts';

const MODELL_MAX = 60_000_000;
/** Farben und Sorten eines Projekts. Gramm über alle Platten, sobald es geslict ist. */
export function leseFarben(buf: Uint8Array): Bedarf[] {
	const zip = unzipSync(buf, { filter: (f) => (/^Metadata\/(project_settings|model_settings|slice_info)\.config$/.test(f.name) && f.originalSize < 20_000_000) || (/\.model$/.test(f.name) && f.originalSize < MODELL_MAX) });
	const text = (n: string) => (zip[n] ? Buffer.from(zip[n]).toString('utf8') : '');
	const xml = text('Metadata/slice_info.config'), summe = new Map<number, Bedarf & { g: number }>();
	for (const [, nr] of xml.matchAll(/key="index"\s+value="(\d+)"/g)) for (const f of leseGramm(xml, Number(nr))) {
		const da = summe.get(f.index);
		if (da) da.g += f.g; else summe.set(f.index, { typ: f.typ, farbe: f.farbe, g: f.g });
	}
	if (summe.size) return [...summe.values()];
	let p: { filament_colour?: string[]; filament_type?: string[] };
	try { p = JSON.parse(text('Metadata/project_settings.config') || '{}'); } catch { return []; }
	const alle = (p.filament_colour ?? []).map((f, i) => ({ typ: p.filament_type?.[i] ?? 'PLA', farbe: f.slice(0, 7).toUpperCase(), g: null }));
	// Bemalte Modelle können jede Farbe benutzen; sonst zählt, was den Objekten zugewiesen ist.
	const bemalt = Object.entries(zip).some(([n, b]) => n.endsWith('.model') && Buffer.from(b.buffer, b.byteOffset, b.length).includes('paint_color'));
	const benutzt = new Set([...text('Metadata/model_settings.config').matchAll(/key="extruder" value="(\d+)"/g)].map((m) => Number(m[1]) - 1));
	return bemalt || !benutzt.size ? alle : alle.filter((_, i) => benutzt.has(i));
}

export const einreihen = (projektId: number) => {
	const p = projekt(projektId);
	if (!p) throw new Fehler(t('Das Projekt gibt es nicht mehr.'));
	let f: Bedarf[] = [];
	try { f = leseFarben(fs.readFileSync(pfadVon(p.hash))); } catch { /* ohne Farben geht es auch */ }
	return db.prepare('INSERT OR IGNORE INTO warteschlange (projekt_id, filamente, created_at) VALUES (?, ?, ?)').run(projektId, JSON.stringify(f), new Date().toISOString()).changes > 0;
};
export const austragen = (id: number) => db.prepare('DELETE FROM warteschlange WHERE id = ?').run(id).changes > 0;
export const eingereiht = () => new Set((db.prepare('SELECT projekt_id FROM warteschlange').all() as { projekt_id: number }[]).map((r) => r.projekt_id));

export type Wartend = { id: number; projekt_id: number; name: string; bild: number; hash: string; plan_min: number | null; pausen: number[]; geslict: boolean; check: Pruefung; ampel: Ampel };
export function schlange(): Wartend[] {
	const z = db.prepare('SELECT w.id, w.projekt_id, w.filamente, p.name, p.hash, p.lizenz, p.designer, p.erlaubnis, p.plan_g, p.plan_min, p.bild IS NOT NULL AS bild FROM warteschlange w JOIN projekte p ON p.id = w.projekt_id ORDER BY w.id').all() as { id: number; projekt_id: number; filamente: string; name: string; hash: string; bild: number; lizenz: string | null; designer: string; erlaubnis: number; plan_g: number | null; plan_min: number | null }[];
	const sl = slices(100), fach = slots(), sp = alleSpulen();
	return z.map((w) => {
		const s = sl.find((x) => norm(x.name) === norm(w.name));
		return { id: w.id, projekt_id: w.projekt_id, name: w.name, bild: w.bild, hash: w.hash, plan_min: s?.plan_min ?? w.plan_min, pausen: s?.pausen ?? [], geslict: !!s || w.plan_g !== null, ampel: ampel(w), check: pruefe(s?.filamente ?? (JSON.parse(w.filamente) as Bedarf[]), fach, sp) };
	}).sort((a, b) => a.check.fehlt - b.check.fehlt || a.check.knapp - b.check.knapp || a.id - b.id);
}
/** Fertig gedruckt: gleichnamige Einträge verschwinden von selbst. */
export function gedruckt(name: string) {
	const n = norm(name);
	for (const w of db.prepare('SELECT w.id, p.name FROM warteschlange w JOIN projekte p ON p.id = w.projekt_id').all() as { id: number; name: string }[]) if (norm(w.name) === n) austragen(w.id);
}
