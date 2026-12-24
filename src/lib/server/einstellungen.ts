/** Einstellungen stehen in der Datenbank und werden im Browser geändert. */
import { db } from './db.ts';
import { region, WAEHRUNGEN, type Region } from '../sprache.ts';

export const einstellung = (n: string) => (db.prepare('SELECT wert FROM einstellungen WHERE name = ?').get(n) as { wert: string } | undefined)?.wert;
export const setze = (n: string, w: string) => db.prepare('INSERT INTO einstellungen (name, wert) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET wert = excluded.wert').run(n, w);
export const entferne = (n: string) => db.prepare('DELETE FROM einstellungen WHERE name = ?').run(n);

const zoneGueltig = (z: string) => { try { new Intl.DateTimeFormat('de', { timeZone: z }); return true; } catch { return false; } };
/** Übernimmt nur gültige Angaben, der Rest bleibt, wie er war. */
export function regionSetzen(r: Partial<Record<keyof Region, string>>) {
	if (r.sprache === 'de' || r.sprache === 'en') setze('sprache', r.sprache);
	if (r.zone && zoneGueltig(r.zone)) setze('zone', r.zone);
	if (r.waehrung && WAEHRUNGEN.includes(r.waehrung)) setze('waehrung', r.waehrung);
	regionLaden();
}
export function regionLaden() {
	const s = einstellung('sprache');
	if (s === 'de' || s === 'en') region.sprache = s;
	region.zone = einstellung('zone') ?? region.zone;
	region.waehrung = einstellung('waehrung') ?? region.waehrung;
}
/** Vor der Einrichtung zählt, was der Browser bevorzugt. */
export const spracheRaten = (kopf: string | null) => { if (!einstellung('sprache')) region.sprache = /^\s*de/i.test(kopf ?? '') ? 'de' : 'en'; };
regionLaden();
