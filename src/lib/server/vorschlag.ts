import { linien, marken } from './katalog.ts';
import { slots } from './werkstatt.ts';
import { slotName, type Vorschlag } from '../typen.ts';

/** Katalogeintrag als Vorschlag. */
export function ausKatalog(markeId: string, farbId: string, net?: number): Vorschlag | null {
	const brand = marken.find((m) => m.id === markeId)?.name;
	for (const l of linien(markeId) ?? []) {
		const c = l.colors.find((x) => x.id === farbId);
		if (!c || !brand) continue;
		const g = net ?? c.sizes.find(([n]) => n === 1000)?.[0] ?? c.sizes[0]?.[0] ?? 1000;
		return { brand, material: l.material, line: l.line, color: c.name, hexes: c.hex, net_g: g, tare_g: c.sizes.find(([n]) => n === g)?.[1] ?? null, catalog_id: c.id };
	}
	return null;
}
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const abstand = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

/** Bambu-Spule nach Chip-Angaben: gleiche Sorte, nächstliegende Farbe (sonst null). */
export function ausChip(sorte: string, farbe: string, net: number | null): Vorschlag | null {
	const l = linien('bambu_lab')?.find((x) => x.line.toLowerCase() === sorte.toLowerCase());
	if (!l || !farbe) return null;
	const c = l.colors.filter((x) => x.hex.length === 1).sort((a, b) => abstand(a.hex[0], farbe) - abstand(b.hex[0], farbe))[0];
	return c && abstand(c.hex[0], farbe) <= 25 ? ausKatalog('bambu_lab', c.id, net ?? undefined) : null;
}

/** Was der Drucker über ein unbekanntes Fach weiß. */
export function ausSlot(slot: string) {
	const s = slots().find((x) => x.slot === slot);
	if (!s || s.leer || s.spool_id) return null;
	return { slot, name: slotName(slot), chip: !!s.uuid, prozent: s.uuid ? s.prozent : null, vorschlag: s.uuid ? ausChip(s.sorte, s.farbe, s.gewicht) : null };
}
