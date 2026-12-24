/** Geslicte Platten, die Bambu Studio auf demselben PC gerade abgelegt hat (studio.ts). Daraus wird der Check vor dem Druck. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { alleSpulen, db } from './db.ts';
import { Fehler } from './eingabe.ts';
import { GcodeLeser, type Platte } from './gcode.ts';
import { pruefe, saetze, type Pruefung } from './pruefung.ts';
import { slots } from './werkstatt.ts';
import type { Filament } from './bambu.ts';
import { t } from '../sprache.ts';

export type Slice = { id: number; name: string; schichten: number; pausen: number[]; plan_min: number | null; filamente: Filament[]; at: string };
type Zeile = Omit<Slice, 'pausen' | 'filamente'> & { pausen: string; filamente: string };
const aus = (z: Zeile): Slice => ({ ...z, pausen: z.pausen.split(',').map(Number).filter(Boolean), filamente: JSON.parse(z.filamente) });
const SPALTEN = 'id, name, schichten, pausen, plan_min, filamente, at';
const MAX_ENTPACKT = 1_500_000_000;

export const slices = (n = 50) => (db.prepare(`SELECT ${SPALTEN} FROM slices ORDER BY at DESC, id DESC LIMIT ?`).all(n) as Zeile[]).map(aus);

/** Liest den G-Code im Durchlauf; gespeichert werden nur die Eckdaten. */
export async function sliceLesen(datei: string): Promise<{ hash: string; p: Platte }> {
	const l = new GcodeLeser(), h = createHash('sha256');
	let n = 0;
	try {
		for await (const teil of fs.createReadStream(datei)) {
			if ((n += teil.length) > MAX_ENTPACKT) throw new Fehler(t('Die Datei ist zu groß.'));
			h.update(teil); l.stueck(teil);
		}
	} catch (e) { if (e instanceof Fehler) throw e; throw new Fehler(t('Der G-Code ließ sich nicht lesen.')); }
	const p = l.fertig();
	if (!p.schichten || !p.fil.length) throw new Fehler(t('Das ist kein geslicter G-Code aus Bambu Studio.'));
	return { hash: h.digest('hex'), p };
}

export const sliceMerken = db.transaction((hash: string, name: string, p: Platte, at = new Date().toISOString()): Slice => {
	db.prepare(`INSERT INTO slices (hash, name, schichten, pausen, plan_min, filamente, at) VALUES (?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (hash) DO UPDATE SET name = excluded.name, at = excluded.at`)
		.run(hash, name.slice(0, 120) || t('Ohne Namen'), p.schichten, p.pausen.join(','), p.min, JSON.stringify(p.fil), at);
	db.prepare('DELETE FROM slices WHERE id NOT IN (SELECT id FROM slices ORDER BY at DESC, id DESC LIMIT 100)').run();
	return aus(db.prepare(`SELECT ${SPALTEN} FROM slices WHERE hash = ?`).get(hash) as Zeile);
});

export const sliceCheck = (s: Slice): Pruefung => pruefe(s.filamente, slots(), alleSpulen());

/** Text für die Meldung am PC, leer wenn nichts zu tun ist. */
export function sliceMeldung(s: Slice) {
	const p = sliceCheck(s), z = saetze(p);
	const pause = s.pausen.length ? t('Pause in Schicht {0}.', s.pausen.join(', ')) : '';
	return { titel: z.length ? (p.fehlt ? t('Vor dem Druck: Filament wechseln') : t('Vor dem Druck: Filament reicht nicht')) : pause ? t('Bereit zum Drucken') : '', text: [...z, pause].filter(Boolean).join('\n') };
}

/** Die zuletzt geslicte Platte, solange sie frisch ist und danach noch kein Druck begonnen hat. */
export function naechster(jetzt = Date.now()): (Slice & { check: Pruefung }) | null {
	const s = slices(1)[0];
	if (!s || jetzt - Date.parse(s.at) > 60 * 60_000) return null;
	if (db.prepare('SELECT 1 FROM prints WHERE started_at > ?').get(s.at)) return null;
	return { ...s, check: sliceCheck(s) };
}
