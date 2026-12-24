/** Passt eine geslicte Platte zu dem, was gerade im AMS steckt? */
import { slotName, titel, type Slot, type Spule } from '../typen.ts';
import { familie } from '../farbe.ts';
import type { Filament } from './bambu.ts';
import { t } from '../sprache.ts';

export type Bedarf = Pick<Filament, 'typ' | 'farbe'> & { g: number | null };
export type Tipp = { code: string; name: string; rest: number; slot: string | null };
export type Posten = Bedarf & { farbname: string; lage: 'passt' | 'aehnlich' | 'knapp' | 'fehlt'; slot: string | null; name: string; rest: number | null; tipp: Tipp | null };
export type Pruefung = { posten: Posten[]; fehlt: number; knapp: number };

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const abstand = (a: string, b: string) => {
	if (!/^#[0-9a-f]{6}/i.test(a) || !/^#[0-9a-f]{6}/i.test(b)) return Infinity;
	const x = rgb(a), y = rgb(b);
	return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
/** Bis hier gilt eine Farbe als dieselbe: Schwarz im Slicer (#161616) und auf der Spule (#000000) liegen 38 auseinander. */
const GLEICH = 60, AEHNLICH = 150;
const sorte = (t: string) => t.trim().toUpperCase();

export function pruefe(bedarf: Bedarf[], slots: Slot[], spulen: Spule[]): Pruefung {
	const da = spulen.filter((s) => !s.archived_at), steckt = new Set(slots.map((x) => x.spool_id));
	const faecher = slots.filter((x) => !x.leer || x.spool_id).flatMap((x) => {
		const s = da.find((y) => y.id === x.spool_id);
		return s || x.farbe ? [{ slot: x.slot, spule: s, typ: sorte(s?.material ?? x.typ), farbe: s?.hexes[0] ?? x.farbe }] : [];
	});
	const verplant = new Map<number, number>();
	const posten = bedarf.map((b): Posten => {
		const passend = <T extends { farbe: string }>(l: T[], max: number) => l.map((x) => ({ x, d: abstand(x.farbe, b.farbe) })).filter((y) => y.d <= max).sort((p, q) => p.d - q.d)[0]?.x;
		const fam = familie([b.farbe || '#808080']), verwandt = (x: { farbe: string }) => familie([x.farbe]) === fam;
		const imAms = faecher.filter((x) => x.typ === sorte(b.typ)), genau = passend(imAms, GLEICH), f = genau ?? passend(imAms.filter(verwandt), AEHNLICH);
		let lage: Posten['lage'] = genau ? 'passt' : f ? 'aehnlich' : 'fehlt';
		if (f?.spule && b.g !== null) {
			const n = (verplant.get(f.spule.id) ?? 0) + b.g;
			verplant.set(f.spule.id, n);
			if (n > f.spule.rest) lage = 'knapp';
		}
		let tipp: Tipp | null = null;
		if (lage === 'knapp' || lage === 'fehlt') {
			const t = passend(da.filter((s) => !steckt.has(s.id) && sorte(s.material) === sorte(b.typ) && s.rest >= (b.g ?? 1)).map((s) => ({ s, farbe: s.hexes[0] })).filter(verwandt), AEHNLICH)?.s;
			if (t) tipp = { code: t.code, name: `${t.color}, ${titel(t)}`, rest: t.rest, slot: f?.slot ?? null };
		}
		return { ...b, farbname: t(fam), lage, slot: f?.slot ?? null, name: f?.spule ? `${f.spule.color}, ${titel(f.spule)}` : f ? f.typ : '', rest: f?.spule?.rest ?? null, tipp };
	});
	return { posten, fehlt: posten.filter((p) => p.lage === 'fehlt').length, knapp: posten.filter((p) => p.lage === 'knapp').length };
}

const gr = (g: number) => `${Math.ceil(g)} g`;
/** Kurze Sätze für die Meldung am PC. Leer, wenn alles passt. */
export function saetze(p: Pruefung): string[] {
	return p.posten.filter((x) => x.lage === 'knapp' || x.lage === 'fehlt').map((x) => {
		const hilfe = x.tipp ? t(' Passt: {0} ({1} g).', x.tipp.name, x.tipp.rest) : '';
		return x.lage === 'knapp'
			? t('{0} reicht nicht: {1} hat noch {2} g, gebraucht werden {3}.{4}', slotName(x.slot!), x.name, x.rest, gr(x.g!), hilfe)
			: t('Nicht im AMS: {0}, {1}{2}.{3}', x.farbname, x.typ, x.g ? `, ${gr(x.g)}` : '', hilfe);
	});
}
