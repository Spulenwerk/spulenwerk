/** Projekte aus Bambu Studio: auf demselben PC von selbst übernommen (studio.ts) oder von Hand hochgeladen. */
import { db } from './db.ts';
import fs from 'node:fs';
import { aufraeumen, groesse, leseProjekt, pfadVon, speichere } from './dateien.ts';
import { Fehler } from './eingabe.ts';
import { leseLizenz } from './lizenz.ts';
import { t } from '../sprache.ts';

export type Projekt = { id: number; name: string; pfad: string | null; hash: string; quelle: 'studio' | 'upload'; plan_g: number | null; plan_min: number | null; geaendert_at: string; created_at: string; bild: number; groesse: number; lizenz: string | null; designer: string; erlaubnis: number };
const SPALTEN = 'p.id, p.name, p.pfad, p.hash, p.quelle, p.plan_g, p.plan_min, p.geaendert_at, p.created_at, p.lizenz, p.designer, p.erlaubnis, p.bild IS NOT NULL AS bild, d.groesse';
const now = () => new Date().toISOString();

export const istZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
export const nameAus = (datei: string) => datei.split(/[\\/]/).pop()!.replace(/\.(gcode\.)?3mf$/i, '').slice(0, 120) || t('Ohne Namen');

/** Legt ein Projekt an oder aktualisiert es (gleicher Pfad). Unveränderte Dateien kosten nichts. */
export function projektAblegen(a: { datei: string; pfad: string | null; quelle: Projekt['quelle']; buf: Uint8Array }) {
	if (!istZip(a.buf)) throw new Fehler(t('Das ist keine 3MF-Datei.'));
	let info: ReturnType<typeof leseProjekt>;
	try { info = leseProjekt(a.buf); } catch { throw new Fehler(t('Die 3MF-Datei ließ sich nicht lesen.')); }
	const hash = speichere(a.buf), name = nameAus(a.datei), l = leseLizenz(a.buf);
	const da = a.pfad ? (db.prepare('SELECT id, hash FROM projekte WHERE pfad = ?').get(a.pfad) as { id: number; hash: string } | undefined) : undefined;
	if (da?.hash === hash) return { id: da.id, neu: false, geaendert: false };
	const id = db.transaction(() => {
		if (da) {
			db.prepare('UPDATE projekte SET name = ?, hash = ?, plan_g = ?, plan_min = ?, bild = ?, geaendert_at = ?, lizenz = ?, designer = ? WHERE id = ?').run(name, hash, info.plan_g, info.plan_min, info.bild, now(), l.lizenz, l.designer, da.id);
			return da.id;
		}
		return Number(db.prepare('INSERT INTO projekte (name, pfad, hash, quelle, plan_g, plan_min, bild, geaendert_at, created_at, lizenz, designer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.run(name, a.pfad, hash, a.quelle, info.plan_g, info.plan_min, info.bild, now(), now(), l.lizenz, l.designer).lastInsertRowid);
	})();
	if (da) aufraeumen();
	return { id, neu: !da, geaendert: !!da };
}

export const projekte = () => db.prepare(`SELECT ${SPALTEN} FROM projekte p JOIN dateien d ON d.hash = p.hash ORDER BY p.geaendert_at DESC`).all() as Projekt[];
export const projekt = (id: number) => (db.prepare(`SELECT ${SPALTEN} FROM projekte p JOIN dateien d ON d.hash = p.hash WHERE p.id = ?`).get(id) as Projekt | undefined) ?? null;
export const erlaubnisSetzen = (id: number, ja: boolean) => db.prepare('UPDATE projekte SET erlaubnis = ? WHERE id = ?').run(ja ? 1 : 0, id).changes > 0;
/** Projekte von früher haben noch keine Lizenz eingetragen: einmal nachlesen, eines nach dem anderen. */
export async function lizenzenNachlesen() {
	for (const p of db.prepare('SELECT id, hash FROM projekte WHERE lizenz IS NULL').all() as { id: number; hash: string }[]) {
		let l = { lizenz: '', designer: '' };
		try { l = leseLizenz(fs.readFileSync(pfadVon(p.hash))); } catch { /* Datei fehlt: gilt als unbekannt */ }
		db.prepare('UPDATE projekte SET lizenz = ?, designer = ? WHERE id = ?').run(l.lizenz, l.designer, p.id);
		await new Promise((r) => setImmediate(r));
	}
}
export const projektBild = (id: number) => (db.prepare('SELECT bild FROM projekte WHERE id = ?').get(id) as { bild: Buffer | null } | undefined)?.bild ?? null;
export function projektLoeschen(id: number) {
	const weg = db.prepare('DELETE FROM projekte WHERE id = ?').run(id).changes > 0;
	if (weg) aufraeumen();
	return weg;
}
export { groesse };
