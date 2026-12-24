/** Messwerte, Vorschaubilder, Wartung und Auswertungen. */
import { db } from './db.ts';
import { einstellung, setze } from './einstellungen.ts';
import { KNAPP_G, verdruckt, type Druck, type Messpunkt, type Spule, type Wartung, type Werte } from '../typen.ts';

const TAG = 86_400;
let zuletzt = 0, geputzt = 0;
/** Alle 60 s beim Drucken, sonst alle 10 Minuten. Nach 90 Tagen wird gelöscht. */
export function messen(w: Werte, druckt: boolean, jetzt = Math.floor(Date.now() / 1000)) {
	if (jetzt - zuletzt < (druckt ? 60 : 600) || w.duese === null) return;
	zuletzt = jetzt;
	db.prepare('INSERT OR REPLACE INTO messwerte (at, duese, bett, kammer, feuchte, ams_temp) VALUES (?, ?, ?, ?, ?, ?)').run(jetzt, w.duese, w.bett, w.kammer, w.feuchte, w.amsTemp);
	if (jetzt - geputzt > TAG) { geputzt = jetzt; db.prepare('DELETE FROM messwerte WHERE at < ?').run(jetzt - 90 * TAG); }
}
export function messwerte(von: number, bis: number): Messpunkt[] {
	const b = Math.max(60, Math.ceil((bis - von) / 300));
	return db.prepare(
		`SELECT MIN(at) AS t, ROUND(AVG(duese),1) AS duese, ROUND(AVG(bett),1) AS bett, ROUND(AVG(kammer),1) AS kammer, ROUND(AVG(feuchte),1) AS feuchte, ROUND(AVG(ams_temp),1) AS amsTemp
		 FROM messwerte WHERE at BETWEEN ? AND ? GROUP BY at / ? ORDER BY t`
	).all(von, bis, b) as Messpunkt[];
}

// ---------- Vorschaubild ----------
export function merkeBild(id: number, png: Uint8Array | undefined, min: number | null) {
	if (min) db.prepare('UPDATE prints SET plan_min = ? WHERE id = ?').run(min, id);
	const echt = png && png.length < 1_000_000 && [0x89, 0x50, 0x4e, 0x47].every((b, i) => png[i] === b);
	if (echt) db.prepare('INSERT OR REPLACE INTO print_images (print_id, png) VALUES (?, ?)').run(id, Buffer.from(png));
}
export const bild = (id: number) => (db.prepare('SELECT png FROM print_images WHERE print_id = ?').get(id) as { png: Buffer } | undefined)?.png ?? null;
export const mitBild = () => new Set((db.prepare('SELECT print_id FROM print_images').all() as { print_id: number }[]).map((r) => r.print_id));

/** Materialkosten in Cent; null, wenn für keine der Spulen ein Preis bekannt ist. */
export function kosten(d: Druck): { cent: number; vollstaendig: boolean } | null {
	let cent = 0, mit = 0;
	for (const f of d.filamente) {
		const s = f.spool_id ? (db.prepare('SELECT price_cents, net_g FROM spools WHERE id = ?').get(f.spool_id) as { price_cents: number | null; net_g: number }) : undefined;
		if (s?.price_cents == null) continue;
		mit++; cent += (s.price_cents * verdruckt(d.status === 'laeuft' ? { ...d, status: 'fertig' } : d, f.g)) / s.net_g;
	}
	return mit ? { cent, vollstaendig: mit === d.filamente.length } : null;
}

// ---------- Wartung ----------
const gedruckt = () => ((db.prepare('SELECT SUM(MAX(0, julianday(ended_at) - julianday(started_at))) AS d FROM prints WHERE ended_at IS NOT NULL').get() as { d: number | null }).d ?? 0) * 24;
export const vorher = () => Number(einstellung('stunden_vorher')) || 0;
export const druckstunden = () => vorher() + gedruckt();

export function wartung(jetzt = Date.now()): Wartung[] {
	const h = gedruckt();
	return (db.prepare('SELECT * FROM wartung ORDER BY id').all() as { id: number; name: string; stunden: number | null; tage: number | null; erledigt_at: string; erledigt_h: number }[])
		.map((w) => {
			const seit_h = Math.max(0, h - w.erledigt_h), seit_tage = Math.floor((jetzt - Date.parse(w.erledigt_at)) / (TAG * 1000));
			const anteil = Math.max(w.stunden ? seit_h / w.stunden : 0, w.tage ? seit_tage / w.tage : 0);
			return { id: w.id, name: w.name, stunden: w.stunden, tage: w.tage, seit_h, seit_tage, anteil, faellig: anteil >= 1 };
		});
}
export const wartungErledigt = (id: number) => db.prepare('UPDATE wartung SET erledigt_at = ?, erledigt_h = ? WHERE id = ?').run(new Date().toISOString(), gedruckt(), id).changes > 0;
export const wartungAendern = (id: number, stunden: number | null, tage: number | null) => db.prepare('UPDATE wartung SET stunden = ?, tage = ? WHERE id = ?').run(stunden, tage, id).changes > 0;
export const faellig = () => wartung().filter((w) => w.faellig).length;

/** Düse: der Drucker meldet keinen Verschleiß, deshalb zählen wir selbst mit. Schleifende Filamente gesondert. */
const SCHLEIFT = /\b(cf|gf)\b|-(cf|gf)|carbon|glas|glow|luminous|wood|holz|marble|marmor|metal|sparkle|stardust|galaxy/i;
export function duese() {
	const seit = einstellung('duese_seit') ?? '';
	const r = db.prepare(
		`SELECT f.g, f.typ, s.line, s.material, p.status, p.prozent FROM print_filaments f JOIN prints p ON p.id = f.print_id LEFT JOIN spools s ON s.id = f.spool_id
		 WHERE p.status <> 'laeuft' AND p.ended_at > ?`
	).all(seit) as { g: number; typ: string; line: string | null; material: string | null; status: Druck['status']; prozent: number }[];
	const h = (db.prepare('SELECT SUM(MAX(0, julianday(ended_at) - julianday(started_at))) AS d FROM prints WHERE ended_at > ?').get(seit) as { d: number | null }).d ?? 0;
	let g = 0, schleifend = 0;
	for (const x of r) { const v = verdruckt(x, x.g); g += v; if (SCHLEIFT.test(`${x.typ} ${x.material ?? ''} ${x.line ?? ''}`)) schleifend += v; }
	return { seit: seit || null, stunden: h * 24, g, schleifend };
}
export const dueseNeu = () => setze('duese_seit', new Date().toISOString());

// ---------- Auswertung ----------
export function statistik() {
	const alle = db.prepare(
		`SELECT substr(e.at, 1, 7) AS monat, -e.delta_g AS g, s.material, s.color, s.hexes, s.price_cents, s.net_g FROM events e JOIN spools s ON s.id = e.spool_id WHERE e.kind = 'verbrauch'`
	).all() as { monat: string; g: number; material: string; color: string; hexes: string; price_cents: number | null; net_g: number }[];
	const summe = <K extends string>(k: (x: (typeof alle)[number]) => K) => {
		const m = new Map<K, number>();
		for (const x of alle) m.set(k(x), (m.get(k(x)) ?? 0) + x.g);
		return m;
	};
	const jetzt = new Date(), monate: string[] = [];
	for (let i = 11; i >= 0; i--) monate.push(new Date(Date.UTC(jetzt.getUTCFullYear(), jetzt.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
	const pm = summe((x) => x.monat);
	const d = db.prepare("SELECT COUNT(*) AS n, SUM(status = 'abgebrochen') AS ab FROM prints WHERE status <> 'laeuft'").get() as { n: number; ab: number | null };
	const mitPreis = alle.filter((x) => x.price_cents !== null);
	return {
		gesamt: alle.reduce((n, x) => n + x.g, 0),
		cent: mitPreis.reduce((n, x) => n + (x.price_cents! * x.g) / x.net_g, 0), ohnePreis: alle.length - mitPreis.length,
		drucke: d.n, abgebrochen: d.ab ?? 0,
		monate: monate.map((m) => ({ name: m, g: pm.get(m) ?? 0 })),
		material: [...summe((x) => x.material)].map(([name, g]) => ({ name, g })).sort((a, b) => b.g - a.g),
		farben: [...summe((x) => JSON.stringify([x.color, JSON.parse(x.hexes)]))].map(([k, g]) => { const [name, hexes] = JSON.parse(k) as [string, string[]]; return { name, hexes, g }; }).sort((a, b) => b.g - a.g).slice(0, 12)
	};
}
/** Fast leere oder in den letzten 90 Tagen aufgebrauchte Filamente, von denen nicht genug da ist. */
export function nachkaufen(alle: Spule[], jetzt = Date.now()) {
	const gruppen = new Map<string, Spule[]>();
	for (const s of alle) {
		if (s.archived_at && jetzt - Date.parse(s.archived_at) > 90 * TAG * 1000) continue;
		const k = `${s.brand}|${s.line}|${s.color}`.toLowerCase();
		gruppen.set(k, [...(gruppen.get(k) ?? []), s]);
	}
	return [...gruppen.values()].map((l) => ({ spule: l.find((s) => !s.archived_at) ?? l[0], rest: l.reduce((n, s) => n + (s.archived_at ? 0 : s.rest), 0) })).filter((x) => x.rest <= KNAPP_G).sort((a, b) => a.rest - b.rest);
}
