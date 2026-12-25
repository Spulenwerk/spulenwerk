/** Schnittstelle für die Spulenstation (ESP32 mit NFC-Leser, Quellen in station/). Gleiche Buchungslogik wie die Webseiten, eigener Schlüssel je Station. */
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { alleSpulen, anlegen, db, eigeneMarken, spule } from './db.ts';
import { Fehler } from './eingabe.ts';
import { laufenderDruck, slots, slotVon, zuordnen } from './werkstatt.ts';
import { pause } from './drucker.ts';
import { einstellung } from './einstellungen.ts';
import { APP } from './pfade.ts';
import { slotName, titel } from '../typen.ts';
import { region, t } from '../sprache.ts';

/** Der Stand am Server hat sich geändert, seit die Station ihn zuletzt gesehen hat. Dann gilt der Server. */
export class Konflikt extends Error {}

const MATERIALIEN = ['PLA', 'PETG', 'ABS', 'TPU'];
const GROESSEN = [1000, 250];
export const FARBEN = [
	{ name: 'Schwarz', hex: '#161616' }, { name: 'Weiß', hex: '#FFFFFF' }, { name: 'Grau', hex: '#8E9089' }, { name: 'Rot', hex: '#C8102E' },
	{ name: 'Orange', hex: '#FF6A13' }, { name: 'Gelb', hex: '#FEC600' }, { name: 'Grün', hex: '#00AE42' }, { name: 'Türkis', hex: '#00A3A1' },
	{ name: 'Blau', hex: '#0A2CA5' }, { name: 'Lila', hex: '#6B3FA0' }, { name: 'Pink', hex: '#EC008C' }, { name: 'Braun', hex: '#6F5034' }
];
/** Eigene Marken zuerst, damit die Schnellwahl zum Bestand passt. */
const marken = () => [...new Set([...eigeneMarken(), 'Bambu Lab', 'eSUN'])].filter((m) => m !== 'Sonstige' && m !== t('Sonstige')).slice(0, 7).concat(t('Sonstige'));

/** Auf den kleinen Tasten ist wenig Platz: bei mehreren AMS wie in Bambu Studio A1 bis D4. */
function kurz(slot: string, mehrere: boolean): string {
	if (slot === 'ext') return t('Extern');
	const [ams, fach] = slot.split('-').map(Number);
	return ams >= 128 ? `HT ${ams - 127}` : mehrere ? `${'ABCD'[ams] ?? ams + 1}${fach + 1}` : slotName(slot);
}

/** adresse: womit die Station uns erreicht. Auf neue Sticker kommt die Adresse aus den Einstellungen, falls dort eine steht. */
export function stationStand(adresse = '') {
	const alle = alleSpulen(), da = alle.filter((s) => !s.archived_at);
	const faecher = slots().filter((x) => x.slot !== 'ext').map((x) => ({ slot: x.slot, spool_id: x.spool_id, belegt: !x.leer }));
	faecher.push({ slot: 'ext', spool_id: slots().find((x) => x.slot === 'ext')?.spool_id ?? null, belegt: false });
	const druck = laufenderDruck(), p = pause(), mehrere = faecher.some((x) => x.slot !== 'ext' && Number(x.slot.split('-')[0]) > 0 && Number(x.slot.split('-')[0]) < 128);
	return {
		sprache: region.sprache, sticker: einstellung('adresse') || adresse,
		slots: faecher.map((x) => ({ slot: x.slot, name: kurz(x.slot, mehrere), code: da.find((s) => s.id === x.spool_id)?.code ?? null, belegt: x.belegt })),
		spulen: da.map((s) => ({ code: s.code, farbe: s.color, sorte: titel(s), hexes: s.hexes, rest: s.rest, net: s.net_g, ca: s.basis === 'geschaetzt' })),
		aufgebraucht: alle.filter((s) => s.archived_at).map((s) => s.code),
		druck: druck ? { name: druck.name, prozent: druck.prozent, pause: p && { id: p.id, jetzt: p.art === 'einlegen' || p.art === 'halt', zeile: p.zeile, titel: p.titel, text: p.text } } : null,
		katalog: { marken: marken(), materialien: MATERIALIEN, farben: FARBEN.map((f) => ({ ...f, name: t(f.name) })) },
		firmware: firmwareVersion()
	};
}

type SlotWunsch = { code?: unknown; slot?: unknown; stand?: unknown; fach_stand?: unknown };
/** slot null = Regal. stand/fach_stand: was die Station vorher angezeigt hat; weicht es ab, wird nichts geändert. */
export const stationSlot = db.transaction((w: SlotWunsch) => {
	const s = spule(String(w.code ?? ''));
	if (!s) throw new Fehler(t('Diese Spule gibt es nicht.'));
	if (s.archived_at) throw new Fehler(t('Diese Spule ist als aufgebraucht markiert.'));
	const jetzt = slotVon(s.id), ziel = w.slot === null || w.slot === '' ? null : String(w.slot);
	if (jetzt === ziel) return;
	if (w.stand !== undefined && (w.stand || null) !== jetzt) throw new Konflikt(t('Die Spule wurde inzwischen woanders umgesteckt.'));
	if (ziel === null) return void zuordnen(jetzt!, null);
	if (w.fach_stand !== undefined) {
		const drin = slots().find((x) => x.slot === ziel)?.spool_id ?? null;
		const code = drin === null ? null : (alleSpulen().find((x) => x.id === drin)?.code ?? null);
		if ((w.fach_stand || null) !== code) throw new Konflikt(t('In dem Fach steckt inzwischen eine andere Spule.'));
	}
	if (!zuordnen(ziel, s.id)) throw new Fehler(t('Dieses Fach gibt es nicht.'));
});

type NeuWunsch = { anfrage?: unknown; marke?: unknown; material?: unknown; farbe?: unknown; hex?: unknown; net?: unknown; prozent?: unknown };
// Kam die Antwort nicht an, fragt die Station mit derselben Nummer noch einmal; dann darf keine zweite Spule entstehen.
const erledigt = new Map<string, string>();
export function stationNeu(w: NeuWunsch): string {
	const feld = (v: unknown) => String(v ?? '').trim().slice(0, 80);
	const anfrage = feld(w.anfrage), vorhin = anfrage && erledigt.get(anfrage);
	if (vorhin && spule(vorhin)) return vorhin;
	const brand = feld(w.marke), material = feld(w.material), color = feld(w.farbe), hex = feld(w.hex).toUpperCase(), net = Number(w.net), p = Number(w.prozent ?? NaN);
	if (!brand) throw new Fehler(t('Die Marke fehlt noch.'));
	if (!MATERIALIEN.includes(material)) throw new Fehler(t('Dieses Material kennt die Station nicht.'));
	if (!color || !/^#[0-9A-F]{6}$/.test(hex)) throw new Fehler(t('Wähle noch eine Farbe.'));
	if (!GROESSEN.includes(net)) throw new Fehler(t('Eine volle Spule hat hier 1000 g oder 250 g.'));
	if (!(p >= 0 && p <= 100)) throw new Fehler(t('Schätze den Füllstand zwischen 0 und 100 %.'));
	// Leergewicht von der letzten Spule derselben Marke und Größe, damit Nachwiegen sofort klappt.
	const tare = db.prepare('SELECT tare_g FROM spools WHERE brand = ? AND net_g = ? AND tare_g IS NOT NULL ORDER BY id DESC LIMIT 1').get(brand, net) as { tare_g: number } | undefined;
	const [code] = anlegen(
		{ catalog_id: null, brand, material, line: material, color, hexes: [hex], net_g: net, tare_g: tare?.tare_g ?? null, location: '', price_cents: null },
		p === 100 ? { kind: 'voll', g: net } : { kind: 'geschaetzt', g: Math.round((net * p) / 100) }
	);
	if (anfrage) {
		erledigt.set(anfrage, code);
		if (erledigt.size > 50) erledigt.delete(erledigt.keys().next().value!);
	}
	return code;
}

// Firmware für das Update über WLAN. Sie gehört zu dieser Version von Spulenwerk und liegt im Programmordner.
const ordner = path.join(APP, 'station/firmware');
export function firmwareVersion(): string | null {
	try { return fs.readFileSync(path.join(ordner, 'version.txt'), 'utf8').trim() || null; } catch { return null; }
}
export function firmwareDatei(): Buffer | null {
	try { return fs.readFileSync(path.join(ordner, 'firmware.bin')); } catch { return null; }
}

// ---------- Kopplung ----------
const GUELTIG = 10 * 60_000, VERSUCHE = 5;
let kopplung: { code: string; bis: number; uebrig: number } | null = null;
const summe = (s: string) => createHash('sha256').update(s).digest('hex');
export type Station = { id: number; version: string; created_at: number; gesehen_at: number };

/** Sechs Ziffern, zehn Minuten gültig und nur einmal zu gebrauchen. */
export function koppelcode(jetzt = Date.now()) {
	kopplung = { code: String(randomInt(1_000_000)).padStart(6, '0'), bis: jetzt + GUELTIG, uebrig: VERSUCHE };
	return kopplung.code;
}
export const kopplungOffen = (jetzt = Date.now()) => (kopplung && kopplung.bis > jetzt ? { code: kopplung.code, bis: kopplung.bis } : null);
export const kopplungZu = () => void (kopplung = null);
/** Tauscht den Code gegen den Schlüssel der Station. Nach fünf falschen Versuchen gilt der Code nicht mehr. */
export function koppeln(code: string, version = '', jetzt = Date.now()): string {
	const k = kopplungOffen(jetzt);
	if (!k) throw new Fehler(t('Der Code gilt nicht mehr. Hol dir in Spulenwerk einen neuen.'));
	const eingabe = code.replace(/\D/g, '');
	if (eingabe.length !== 6 || !timingSafeEqual(Buffer.from(eingabe), Buffer.from(k.code))) {
		if (--kopplung!.uebrig <= 0) kopplung = null;
		throw new Fehler(t('Der Code stimmt nicht.'));
	}
	kopplung = null;
	const schluessel = randomBytes(32).toString('base64url');
	db.prepare('INSERT INTO stationen (hash, version, created_at, gesehen_at) VALUES (?, ?, ?, ?)').run(summe(schluessel), version.slice(0, 20), jetzt, jetzt);
	return schluessel;
}
export const stationen = () => db.prepare('SELECT id, version, created_at, gesehen_at FROM stationen ORDER BY id').all() as Station[];
export const stationWeg = (id: number) => db.prepare('DELETE FROM stationen WHERE id = ?').run(id).changes > 0;
/** Prüft den Schlüssel im Kopf „Authorization: Bearer …“ und merkt sich, wann die Station zuletzt da war. */
export function stationErlaubt(kopf: string | null, version: string | null, jetzt = Date.now()): boolean {
	const s = /^Bearer ([\w-]{43})$/.exec(kopf ?? '')?.[1];
	if (!s) return false;
	const z = db.prepare('SELECT id, version, gesehen_at FROM stationen WHERE hash = ?').get(summe(s)) as Station | undefined;
	if (!z) return false;
	const v = (version ?? z.version).slice(0, 20);
	if (jetzt - z.gesehen_at > 60_000 || v !== z.version) db.prepare('UPDATE stationen SET gesehen_at = ?, version = ? WHERE id = ?').run(jetzt, v, z.id);
	return true;
}

/** Nur echtes JSON annehmen: So kann keine fremde Webseite im Browser hierher schreiben. */
export async function stationJson(request: Request): Promise<Record<string, unknown>> {
	if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) throw new Fehler(t('Nur JSON.'));
	const b = await request.json().catch(() => null);
	if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Fehler(t('Das ist kein gültiges JSON.'));
	return b;
}
