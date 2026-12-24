/** Figuren: was ein Stück kostet, was es kosten sollte, wie viele da sind. Alle Beträge in Cent. */
import { db } from './db.ts';
import { Fehler, pflicht, text, zahl } from './eingabe.ts';
import { drucke } from './werkstatt.ts';
import { einstellung, setze } from './einstellungen.ts';
import { minuten, verdruckt, type Druck, type Figur, type Kalkulation, type Posten } from '../typen.ts';
import { t } from '../sprache.ts';

/** Startwerte. teil: 100 heißt, gerechnet wird in Cent, eingegeben in ganzen Einheiten. */
export const ANNAHMEN: Record<'strom' | 'watt' | 'maschine' | 'lohn' | 'filament' | 'ausschuss' | 'gebuehr' | 'fix' | 'gewinn', { name: string; einheit: string; wert: number; teil?: number }> = {
	strom: { name: 'Strompreis', einheit: '{0} je kWh', wert: 33, teil: 100 },
	watt: { name: 'Drucker zieht im Schnitt', einheit: 'Watt', wert: 150 },
	maschine: { name: 'Abnutzung des Druckers', einheit: '{0} je Stunde', wert: 30, teil: 100 },
	lohn: { name: 'Dein Stundenlohn', einheit: '{0}', wert: 15 },
	filament: { name: 'Filament ohne eingetragenen Preis', einheit: '{0} je kg', wert: 20 },
	ausschuss: { name: 'Fehldrucke bei Planwerten', einheit: 'Prozent', wert: 10 },
	gebuehr: { name: 'Verkaufsgebühr', einheit: 'Prozent', wert: 10 },
	fix: { name: 'Verkaufsgebühr je Stück', einheit: '{0}', wert: 50, teil: 100 },
	gewinn: { name: 'Gewinn vom Verkaufspreis', einheit: 'Prozent', wert: 30 }
};
export type Annahmen = Record<keyof typeof ANNAHMEN, number>;
export const annahmen = () => Object.fromEntries(Object.entries(ANNAHMEN).map(([k, a]) => [k, Number(einstellung(`kalk_${k}`) ?? a.wert)])) as Annahmen;
export const annahmenSetzen = db.transaction((a: Annahmen) => { for (const k of Object.keys(ANNAHMEN)) setze(`kalk_${k}`, String(a[k as keyof Annahmen])); });

type Roh = { material: number; min: number; kwh: number };
/** Kosten eines Drucks; null, wenn die Grammzahlen fehlen. */
function rohkosten(d: Druck, a: Annahmen): (Roh & { ohnePreis: boolean }) | null {
	if (!d.filamente.length) return null;
	let material = 0, ohnePreis = false;
	for (const f of d.filamente) {
		const s = f.spool_id ? (db.prepare('SELECT price_cents, net_g FROM spools WHERE id = ?').get(f.spool_id) as { price_cents: number | null; net_g: number } | undefined) : undefined;
		if (s?.price_cents == null) ohnePreis = true;
		material += verdruckt(d, f.g) * (s?.price_cents != null ? s.price_cents / s.net_g : a.filament / 10);
	}
	const min = minuten(d);
	return { material, min, kwh: (min / 60) * (a.watt / 1000), ohnePreis };
}

export type FigurDruck = Druck & { stueck: number; gut: number };
const drucken = (id: number): FigurDruck[] => {
	const z = new Map((db.prepare('SELECT print_id, stueck, gut FROM figur_drucke WHERE figur_id = ?').all(id) as { print_id: number; stueck: number; gut: number }[]).map((r) => [r.print_id, r]));
	return z.size ? drucke(100_000).flatMap((d) => { const r = z.get(d.id); return r ? [{ ...d, stueck: r.stueck, gut: r.gut }] : []; }) : [];
};

export function kalkuliere(f: Figur, dr: FigurDruck[], a: Annahmen): Kalkulation {
	let roh: Roh | null = null, quelle: Kalkulation['quelle'] = null, ohneGramm = 0, ohnePreis = false, summe: Roh = { material: 0, min: 0, kwh: 0 }, gut = 0;
	for (const d of dr) {
		const r = rohkosten(d, a);
		// Ohne Gramm zählt der Druck weder bei den Kosten noch bei den Stücken, sonst würde das Stück zu billig.
		if (!r) { ohneGramm++; continue; }
		summe = { material: summe.material + r.material, min: summe.min + r.min, kwh: summe.kwh + r.kwh };
		gut += d.gut; ohnePreis ||= r.ohnePreis;
	}
	const ausschuss = 1 - a.ausschuss / 100;
	if (gut) { quelle = 'gedruckt'; roh = { material: summe.material / gut, min: summe.min / gut, kwh: summe.kwh / gut }; }
	else if (f.plan_g && f.plan_min) { quelle = 'geplant'; ohnePreis = false; roh = { material: (f.plan_g * a.filament) / 10 / ausschuss, min: f.plan_min / ausschuss, kwh: ((f.plan_min / 60) * a.watt) / 1000 / ausschuss }; }
	const basis = { drucke: dr.length, stueck: dr.reduce((n, d) => n + d.stueck, 0), gut: dr.reduce((n, d) => n + d.gut, 0), ohneGramm, ohnePreis };
	if (!roh) return { quelle: null, posten: [], kosten: null, vorschlag: null, gewinn: null, marge: null, min: null, jeStunde: null, ...basis };
	const posten: Posten[] = [
		{ name: t('Filament'), cent: roh.material },
		{ name: t('Strom'), cent: roh.kwh * a.strom },
		{ name: t('Abnutzung'), cent: (roh.min / 60) * a.maschine },
		{ name: t('Deine Arbeit'), cent: (f.arbeit_min / 60) * a.lohn * 100 },
		{ name: t('Zubehör und Verpackung'), cent: f.extra_cents }
	];
	const kosten = posten.reduce((n, p) => n + p.cent, 0);
	const vorschlag = Math.ceil((kosten + a.fix) / (1 - (a.gebuehr + a.gewinn) / 100) / 50) * 50;
	const bleibt = (preis: number) => preis * (1 - a.gebuehr / 100) - a.fix - kosten;
	const gewinn = f.preis_cents === null ? null : bleibt(f.preis_cents);
	return { quelle, posten, kosten, vorschlag, gewinn, marge: gewinn === null || !f.preis_cents ? null : gewinn / f.preis_cents, min: roh.min, jeStunde: roh.min ? (gewinn ?? bleibt(vorschlag)) / (roh.min / 60) : null, ...basis };
}

export type Bewegung = { id: number; art: 'verkauft' | 'zugang' | 'abgang'; stueck: number; erloes_cents: number; at: string };
export const bewegungen = (id: number) => db.prepare('SELECT id, art, stueck, erloes_cents, at FROM figur_bewegungen WHERE figur_id = ? ORDER BY id DESC').all(id) as Bewegung[];

export function figur(id: number) {
	const f = db.prepare('SELECT * FROM figuren WHERE id = ?').get(id) as Figur | undefined;
	if (!f) return null;
	const dr = drucken(id), bew = bewegungen(id), a = annahmen(), k = kalkuliere(f, dr, a);
	const weg = (art: Bewegung['art']) => bew.filter((b) => b.art === art).reduce((n, b) => n + b.stueck, 0);
	const verkauft = weg('verkauft'), erloes = bew.reduce((n, b) => n + b.erloes_cents, 0);
	return {
		...f, drucke: dr, bewegungen: bew, kalk: k,
		bestand: k.gut + weg('zugang') - weg('abgang') - verkauft, verkauft, erloes,
		verdient: k.kosten === null ? null : erloes * (1 - a.gebuehr / 100) - verkauft * (a.fix + k.kosten)
	};
}
export const figuren = () => (db.prepare('SELECT id FROM figuren ORDER BY nummer, name').all() as { id: number }[]).map((r) => figur(r.id)!);

type Felder = Omit<Figur, 'id'>;
export const figurAnlegen = (f: Felder) =>
	Number(db.prepare('INSERT INTO figuren (nummer, name, preis_cents, plan_g, plan_min, arbeit_min, extra_cents, created_at) VALUES (@nummer, @name, @preis_cents, @plan_g, @plan_min, @arbeit_min, @extra_cents, @at)').run({ ...f, at: new Date().toISOString() }).lastInsertRowid);
export const figurAendern = (id: number, f: Felder) =>
	db.prepare('UPDATE figuren SET nummer = @nummer, name = @name, preis_cents = @preis_cents, plan_g = @plan_g, plan_min = @plan_min, arbeit_min = @arbeit_min, extra_cents = @extra_cents WHERE id = @id').run({ ...f, id }).changes > 0;
export const figurLoeschen = (id: number) => db.prepare('DELETE FROM figuren WHERE id = ?').run(id).changes > 0;

/** Beendete Drucke, die noch zu keiner Figur gehören. */
export function freieDrucke(): Druck[] {
	const vergeben = new Set((db.prepare('SELECT print_id FROM figur_drucke').all() as { print_id: number }[]).map((r) => r.print_id));
	return drucke(60).filter((d) => d.status !== 'laeuft' && !vergeben.has(d.id));
}
export const druckZuordnen = (id: number, print: number, stueck: number, gut: number) =>
	db.prepare("INSERT OR IGNORE INTO figur_drucke (print_id, figur_id, stueck, gut) SELECT p.id, f.id, ?, ? FROM prints p, figuren f WHERE p.id = ? AND p.status <> 'laeuft' AND f.id = ?").run(stueck, gut, print, id).changes > 0;

/** Ändert den Bestand nur, wenn er dabei nicht unter null fällt. */
const geprueft = (id: number, tu: () => number): boolean => {
	try {
		return db.transaction(() => {
			if (!tu()) return false;
			if (figur(id)!.bestand < 0) throw new Zuwenig();
			return true;
		})();
	} catch (e) { if (e instanceof Zuwenig) return false; throw e; }
};
class Zuwenig extends Error {}
export const bewegen = (id: number, art: Bewegung['art'], stueck: number, stueckpreis = 0) =>
	geprueft(id, () => db.prepare('INSERT INTO figur_bewegungen (figur_id, art, stueck, erloes_cents, at) VALUES (?, ?, ?, ?, ?)').run(id, art, stueck, art === 'verkauft' ? stueck * stueckpreis : 0, new Date().toISOString()).changes);
export const bewegungLoeschen = (id: number, b: number) => geprueft(id, () => db.prepare('DELETE FROM figur_bewegungen WHERE id = ? AND figur_id = ?').run(b, id).changes);
export const druckLoesen = (id: number, print: number) => geprueft(id, () => db.prepare('DELETE FROM figur_drucke WHERE print_id = ? AND figur_id = ?').run(print, id).changes);

/** Anlegen und Ändern teilen sich das Formular. */
const cent = (f: FormData, k: string) => { const n = zahl(f, k); return n === null ? null : Math.round(n * 100); };
export const leseFigur = (f: FormData): Felder => ({
	nummer: text(f, 'nummer', 10), name: pflicht(f, 'name', t('Der Name')), preis_cents: cent(f, 'preis') || null,
	plan_g: zahl(f, 'plan_g') || null, plan_min: (zahl(f, 'plan_h') ?? 0) * 60 + (zahl(f, 'plan_min') ?? 0) || null,
	arbeit_min: zahl(f, 'arbeit') ?? 0, extra_cents: cent(f, 'extra') ?? 0
});
export const stueck = (f: FormData, k: string, min = 1) => {
	const n = zahl(f, k);
	if (n === null || !Number.isInteger(n) || n < min || n > 9999) throw new Fehler(t('Gib eine ganze Stückzahl ein.'));
	return n;
};
export function leseAnnahmen(f: FormData): Annahmen {
	const a = Object.fromEntries(Object.keys(ANNAHMEN).map((k) => [k, (zahl(f, k) ?? 0) * (ANNAHMEN[k as keyof Annahmen].teil ?? 1)])) as Annahmen;
	if (a.gebuehr + a.gewinn >= 100) throw new Fehler(t('Gebühr und Gewinn müssen zusammen unter 100 % bleiben.'));
	if (a.ausschuss >= 100) throw new Fehler(t('Die Fehldrucke müssen unter 100 % bleiben.'));
	return a;
}
