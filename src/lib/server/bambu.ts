/** Deutet die Nachrichten des Druckers. Reine Funktionen, ohne Netz und Datenbank. */
import type { Werte } from '../typen.ts';

type J = Record<string, any>;

export type SlotStand = { slot: string; leer: boolean; typ: string; farbe: string; uuid: string | null; sorte?: string; prozent?: number | null; gewicht?: number | null };
export type Filament = { index: number; typ: string; farbe: string; g: number };

const farbe = (c: unknown) => (/^[0-9a-f]{6}/i.test(String(c ?? '')) ? `#${String(c).slice(0, 6).toUpperCase()}` : '');
const uuid = (u: unknown) => (typeof u === 'string' && /^[0-9A-Fa-f]{16,}$/.test(u) && !/^0+$/.test(u) ? u.toUpperCase() : null);

/** AMS-Fächer aus einer Statusmeldung; null, wenn sie keine vollständigen AMS-Angaben enthält. */
export function leseSlots(p: J): SlotStand[] | null {
	const a = p.ams;
	if (!Array.isArray(a?.ams) || typeof a.tray_exist_bits !== 'string') return null;
	const da = parseInt(a.tray_exist_bits, 16);
	if (!Number.isFinite(da)) return null;
	const raus: SlotStand[] = [];
	for (const u of a.ams as J[]) {
		const ams = Number(u.id);
		if (!Number.isInteger(ams) || !Array.isArray(u.tray)) continue;
		for (const t of u.tray as J[]) {
			const fach = Number(t.id);
			if (!Number.isInteger(fach)) continue;
			// AMS HT (ab 128) belegt die Bits ab 16, ein Fach je Gerät.
			const bit = ams >= 128 ? 16 + ams - 128 : ams * 4 + fach;
			const leer = !((da >>> bit) & 1);
			const chip = leer ? null : uuid(t.tray_uuid);
			raus.push({ slot: `${ams}-${fach}`, leer, typ: leer ? '' : String(t.tray_type ?? ''), farbe: leer ? '' : farbe(t.tray_color), uuid: chip });
			// Sorte, Rest und Gewicht kennt der Drucker nur bei Spulen mit Chip.
			if (chip) Object.assign(raus[raus.length - 1], {
				sorte: String(t.tray_sub_brands ?? '').slice(0, 60),
				prozent: Number(t.remain) >= 0 && Number(t.remain) <= 100 ? Math.round(Number(t.remain)) : null,
				gewicht: Number(t.tray_weight) > 0 ? Math.round(Number(t.tray_weight)) : null
			});
		}
	}
	return raus;
}

/** Slot je Slicer-Filament (Index 0 = Filament 1). null = nicht benutzt. */
export function leseZuordnung(p: J): (string | null)[] {
	if (p.use_ams === false) return Array(16).fill('ext');
	const zwei = p.ams_mapping2, eins = p.ams_mapping;
	const flach = (v: unknown) => {
		const n = Number(v);
		if (!Number.isInteger(n) || n < 0) return null;
		if (n >= 254) return 'ext';
		return n >= 128 ? `${n}-0` : `${n >> 2}-${n & 3}`;
	};
	if (!Array.isArray(zwei) || !zwei.length) return Array.isArray(eins) ? eins.map(flach) : [];
	return zwei.map((m: J, i) => {
		const ams = Number(m?.ams_id), fach = Number(m?.slot_id);
		if (ams >= 254) return Array.isArray(eins) ? flach(eins[i]) : 'ext';
		return Number.isInteger(ams) && Number.isInteger(fach) && ams >= 0 && fach >= 0 && fach < 255 ? `${ams}-${fach}` : null;
	});
}

/** Dasselbe aus der laufenden Statusmeldung: AMS im oberen, Fach im unteren Byte, 65535 = nicht benutzt. */
export const leseBelegung = (m: unknown): (string | null)[] =>
	(Array.isArray(m) ? m : []).map((v) => { const n = Number(v), ams = n >> 8, fach = n & 255; return !Number.isInteger(n) || n < 0 || n === 65535 ? null : ams >= 254 ? 'ext' : `${ams}-${fach}`; });

export const platte = (p: J) => Number(/plate_(\d+)\.gcode/.exec(String(p.param ?? ''))?.[1] ?? p.plate_idx ?? 1);

/** Gramm je Filament aus Metadata/slice_info.config. */
export function leseGramm(xml: string, plattenNr: number): Filament[] {
	const attr = (s: string, k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(s)?.[1] ?? '';
	const platten = [...xml.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map((m) => m[1]);
	const treffer = platten.find((t) => [...t.matchAll(/<metadata\b[^>]*>/g)].some(([m]) => attr(m, 'key') === 'index' && Number(attr(m, 'value')) === plattenNr));
	const t = treffer ?? (platten.length === 1 ? platten[0] : '');
	return [...t.matchAll(/<filament\b[^>]*>/g)]
		.map(([m]) => ({ index: Number(attr(m, 'id')) - 1, typ: attr(m, 'type'), farbe: farbe(attr(m, 'color').replace('#', '')), g: Number(attr(m, 'used_g')) }))
		.filter((f) => f.index >= 0 && f.g > 0);
}

/** Nur verschlüsselte Adressen aus Bambus Speicher laden, nie beliebige Ziele. */
export function darfLaden(url: string): boolean {
	try {
		const u = new URL(url);
		return u.protocol === 'https:' && !u.username && /\.(amazonaws\.com|bambulab\.com|bambulab\.cn|aliyuncs\.com)$/.test(u.hostname);
	} catch {
		return false;
	}
}

/** Geplante Druckzeit der Platte in Minuten. */
export function leseMinuten(xml: string, plattenNr: number): number | null {
	for (const [, t] of xml.matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
		const w = (k: string) => Number(new RegExp(`key="${k}"\\s+value="([^"]*)"`).exec(t)?.[1]);
		if (w('index') === plattenNr && w('prediction') > 0) return Math.round(w('prediction') / 60);
	}
	return null;
}

const zahl = (v: unknown, max: number) => { const n = Number(v); return v !== undefined && v !== null && v !== '' && Number.isFinite(n) && n >= -20 && n <= max ? n : null; };
export function leseWerte(p: J): Werte {
	const a = p.ams?.ams?.[0] ?? {}, k = p.device?.ctc?.info?.temp;
	return {
		duese: zahl(p.nozzle_temper, 400), bett: zahl(p.bed_temper, 200),
		// Gepackt: untere 16 Bit Ist-, obere Soll-Temperatur.
		kammer: zahl(k === undefined ? (p.info?.temp ?? p.chamber_temper) : Number(k) & 0xffff, 100),
		feuchte: zahl(a.humidity_raw, 100), amsTemp: zahl(a.temp, 100)
	};
}
/** Meldungen des Druckers als Codes, wie sie auch im Bambu-Wiki stehen. */
export function leseFehler(p: J): string[] {
	const hex = (n: unknown) => (Number(n) >>> 0).toString(16).toUpperCase().padStart(8, '0');
	const vier = (s: string) => s.match(/.{4}/g)!.join('-');
	const l = (Array.isArray(p.hms) ? p.hms : []).map((h: J) => vier(hex(h.attr) + hex(h.code)));
	if (Number(p.print_error)) l.push(vier(hex(p.print_error)));
	return [...new Set<string>(l)].slice(0, 10);
}
