import { lokal, n, region, t } from './sprache.ts';

export type Spule = {
	id: number;
	code: string;
	brand: string;
	material: string;
	line: string;
	color: string;
	hexes: string[];
	net_g: number;
	tare_g: number | null;
	location: string;
	price_cents: number | null;
	note: string;
	created_at: string;
	archived_at: string | null;
	/** aktueller Rest in Gramm */
	rest: number;
	/** worauf der Rest beruht */
	basis: 'voll' | 'gewogen' | 'geschaetzt';
};
export type Buchung = {
	id: number;
	kind: 'voll' | 'gewogen' | 'geschaetzt' | 'verbrauch';
	set_g: number | null;
	delta_g: number | null;
	note: string;
	at: string;
};
export type KatalogFarbe = { id: string; name: string; hex: string[]; sizes: [number, number | null][] };
export type KatalogLinie = { material: string; line: string; colors: KatalogFarbe[] };

export const KNAPP_G = 150;
export const titel = (s: Pick<Spule, 'brand' | 'line'>) => `${s.brand} ${s.line}`;
export const kg = (g: number) => (g / 1000).toLocaleString(lokal(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + t(' kg');

export type Slot = { slot: string; spool_id: number | null; vorige_id: number | null; typ: string; farbe: string; uuid: string | null; leer: number; sorte: string; prozent: number | null; gewicht: number | null };
export type DruckFilament = { id: number; slot: string; typ: string; farbe: string; g: number; spool_id: number | null; erledigt: 'gebucht' | 'gewogen' | 'ignoriert' | null };
export type Druck = {
	id: number; name: string; status: 'laeuft' | 'fertig' | 'abgebrochen'; prozent: number; hinweis: string; plan_min: number | null; datei: string | null; pausen: string; schichten: number | null;
	started_at: string; ended_at: string | null; filamente: DruckFilament[];
};
export function slotName(slot: string): string {
	if (slot === 'ext') return t('Externe Spule');
	const [ams, fach] = slot.split('-').map(Number);
	if (ams >= 128) return `AMS HT ${ams - 127}`;
	return ams === 0 ? t('Slot {0}', fach + 1) : t('AMS {0}, Slot {1}', ams + 1, fach + 1);
}
/** Anteil der geplanten Gramm, der wirklich verdruckt wurde. Bei Abbruch nach Fortschritt geschätzt. */
export const verdruckt = (d: Pick<Druck, 'status' | 'prozent'>, g: number) =>
	d.status === 'fertig' ? g : Math.round(g * d.prozent) / 100;
/** Vorschlag zum Erfassen, aus Barcode oder AMS-Chip. */
export type Vorschlag = { brand: string; material: string; line: string; color: string; hexes: string[]; net_g: number; tare_g: number | null; catalog_id: string | null };
export type Werte = { duese: number | null; bett: number | null; kammer: number | null; feuchte: number | null; amsTemp: number | null };
export type Messpunkt = { t: number } & Werte;
export type Wartung = { id: number; name: string; stunden: number | null; tage: number | null; seit_h: number; seit_tage: number; anteil: number; faellig: boolean };
export const gr = (g: number, stellen = 1) => `${n(g, stellen)} g`;
export const euro = (c: number) => (c / 100).toLocaleString(lokal(), { style: 'currency', currency: region.waehrung });
export const dauer = (m: number) => (m >= 60 ? t('{0} Std. {1} Min.', Math.floor(m / 60), Math.round(m % 60)) : t('{0} Min.', Math.round(m)));
export const datum = (iso: string) => new Date(iso).toLocaleString(lokal(), { dateStyle: 'medium', timeStyle: 'short', timeZone: region.zone });
export const minuten = (d: Pick<Druck, 'started_at' | 'ended_at'>) => (d.ended_at ? (Date.parse(d.ended_at) - Date.parse(d.started_at)) / 60_000 : 0);
export type Figur = { id: number; nummer: string; name: string; preis_cents: number | null; plan_g: number | null; plan_min: number | null; arbeit_min: number; extra_cents: number };
export type Posten = { name: string; cent: number };
export type Kalkulation = {
	/** gedruckt = aus echten Drucken, geplant = aus Planwerten, null = noch nichts bekannt */
	quelle: 'gedruckt' | 'geplant' | null;
	posten: Posten[]; kosten: number | null; vorschlag: number | null; gewinn: number | null; marge: number | null;
	/** Druckzeit je Stück und Gewinn je Druckstunde, ohne eigenen Preis mit dem Vorschlag gerechnet */
	min: number | null; jeStunde: number | null;
	drucke: number; stueck: number; gut: number; ohneGramm: number; ohnePreis: boolean;
};

export const mb = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${n(b / 1024 / 1024, 1)} MB`);
