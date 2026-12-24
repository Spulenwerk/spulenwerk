import { region, t } from '../sprache.ts';
import type { Spule } from '#lib/typen.ts';

export class Fehler extends Error {}

export const text = (f: FormData, k: string, max = 80) => String(f.get(k) ?? '').trim().slice(0, max);

export function zahl(f: FormData, k: string): number | null {
	const roh = text(f, k);
	if (!roh) return null;
	// Englisch geschrieben ist das Komma in 1,000 ein Tausendertrenner, sonst immer das Dezimalzeichen.
	const n = Number(region.sprache === 'en' && /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(roh) ? roh.replaceAll(',', '') : roh.replace(',', '.'));
	if (!Number.isFinite(n) || n < 0) throw new Fehler(t('„{0}“ ist keine gültige Zahl.', roh));
	return n;
}
export function pflicht(f: FormData, k: string, name: string): string {
	const v = text(f, k);
	if (!v) throw new Fehler(t('{0} fehlt noch.', name));
	return v;
}
export function farben(f: FormData): string[] {
	const h = text(f, 'hexes', 400).toUpperCase().split(',').filter(Boolean);
	if (!h.length || h.length > 12 || !h.every((x) => /^#[0-9A-F]{6}$/.test(x))) throw new Fehler(t('Wähle noch eine Farbe.'));
	return h;
}
export const cent = (f: FormData) => {
	const p = zahl(f, 'price');
	return p === null ? null : Math.round(p * 100);
};
export const gramm = (f: FormData, k: string) => {
	const g = zahl(f, k);
	return g === null ? null : Math.round(g);
};

/** Neuer Ankerwert aus dem Formular: voll, gewogen (brutto − leer) oder geschätzt (Prozent). */
export function anker(f: FormData, net: number, tare: number | null): { kind: Spule['basis']; g: number } {
	const art = text(f, 'art');
	if (art === 'voll') return { kind: 'voll', g: net };
	if (art === 'geschaetzt') {
		const p = zahl(f, 'prozent');
		if (p === null || p > 100) throw new Fehler(t('Schätze den Füllstand zwischen 0 und 100 %.'));
		return { kind: 'geschaetzt', g: Math.round((net * p) / 100) };
	}
	if (art !== 'gewogen') throw new Fehler(t('Gib an, wie viel noch drauf ist.'));
	const brutto = zahl(f, 'brutto');
	if (brutto === null) throw new Fehler(t('Trag ein, was die Waage anzeigt.'));
	if (tare === null) throw new Fehler(t('Das Leergewicht der Spule fehlt noch.'));
	const g = Math.round(brutto - tare);
	if (g < 0) throw new Fehler(t('{0} g ist weniger als die leere Spule ({1} g).', brutto, tare));
	if (g > net * 1.1) throw new Fehler(t('Das wären {0} g Filament auf einer {1}-g-Spule. Prüfe Gewicht und Leergewicht.', g, net));
	return { kind: 'gewogen', g };
}
