/** Sprache, Zeitzone und Währung gelten für die ganze Installation. Deutsche Texte stehen im Code, die englischen in en.ts. */
import { EN } from './en.ts';

export type Region = { sprache: 'de' | 'en'; zone: string; waehrung: string };
export const WAEHRUNGEN = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK'];
export const region: Region = { sprache: 'de', zone: 'Europe/Berlin', waehrung: 'EUR' };

export const setzeRegion = (r: Region) => void Object.assign(region, r);

/** Übersetzt. {0}, {1} … werden durch die weiteren Angaben ersetzt. Unbekanntes bleibt, wie es ist. */
export function t(text: string, ...werte: unknown[]): string {
	const s = region.sprache === 'en' && Object.hasOwn(EN, text) ? EN[text] : text;
	return werte.length ? s.replace(/\{(\d)\}/g, (_, i) => String(werte[Number(i)] ?? '')) : s;
}
export const lokal = () => (region.sprache === 'de' ? 'de-DE' : 'en-GB');
export const n = (x: number, stellen = 2) => x.toLocaleString(lokal(), { maximumFractionDigits: stellen });
/** Zahl für ein Eingabefeld: Komma oder Punkt, ohne Tausendertrennung. */
export const feld = (x: number) => (region.sprache === 'de' ? String(x).replace('.', ',') : String(x));
export const waehrung = () => (0).toLocaleString(lokal(), { style: 'currency', currency: region.waehrung, maximumFractionDigits: 0 }).replace(/[\d\s.,]/g, '');
