/** Druckdateien (3MF). Abgelegt nach Inhalt (SHA-256), damit derselbe Druck nur einmal Platz braucht. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { unzipSync } from 'fflate';
import { db } from './db.ts';
import { DB } from './pfade.ts';
import { leseGramm, leseMinuten } from './bambu.ts';
import { t } from '../sprache.ts';

export const ORDNER = process.env.SPULENWERK_DATEIEN ?? (DB === ':memory:' ? path.join(os.tmpdir(), 'spulenwerk-test') : path.join(path.dirname(DB), 'dateien'));
/** Obergrenze für Druckdateien, die nur an einem Druck hängen. Projekte und Figuren zählen mit, werden aber nie gelöscht. */
export const GRENZE = Number(process.env.SPULENWERK_DATEIEN_MAX_MB ?? 3000) * 1024 * 1024;
export const MAX = 150 * 1024 * 1024;

const istHash = (h: string) => /^[0-9a-f]{64}$/.test(h);
export const pfadVon = (hash: string) => {
	if (!istHash(hash)) throw new Error(t('ungültige Prüfsumme'));
	return path.join(ORDNER, `${hash}.3mf`);
};

/** Legt die Datei ab (atomar über Umbenennen) und gibt die Prüfsumme zurück. */
export function speichere(buf: Uint8Array): string {
	if (buf.length > MAX) throw new Error(t('Datei zu groß'));
	const hash = createHash('sha256').update(buf).digest('hex'), ziel = pfadVon(hash);
	fs.mkdirSync(ORDNER, { recursive: true, mode: 0o750 });
	if (!fs.existsSync(ziel)) {
		const tmp = `${ziel}.${process.pid}.${Date.now()}.tmp`;
		fs.writeFileSync(tmp, buf, { mode: 0o640 });
		fs.renameSync(tmp, ziel);
	}
	db.prepare('INSERT OR IGNORE INTO dateien (hash, groesse, created_at) VALUES (?, ?, ?)').run(hash, buf.length, new Date().toISOString());
	return hash;
}

export const groesse = (hash: string | null) =>
	hash ? ((db.prepare('SELECT groesse FROM dateien WHERE hash = ?').get(hash) as { groesse: number } | undefined)?.groesse ?? null) : null;

/** Dateiname für den Download: lesbar, ohne Pfad- und Steuerzeichen. */
export function dateiname(name: string) {
	const n = name.replace(/\.(gcode\.)?3mf$/i, '').replace(/[^\p{L}\p{N} ._()+-]/gu, '_').replace(/^[ .]+|[ .]+$/g, '').slice(0, 100) || 'druck';
	return `${n}.3mf`;
}

/** Antwort, die die Datei streamt statt sie ganz in den Speicher zu laden. */
export function download(hash: string, name: string): Response | null {
	const p = pfadVon(hash);
	let st: fs.Stats;
	try { st = fs.statSync(p); } catch { return null; }
	const n = dateiname(name), ascii = n.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
	return new Response(Readable.toWeb(fs.createReadStream(p)) as ReadableStream, {
		headers: {
			'content-type': 'model/3mf', 'content-length': String(st.size), 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store',
			'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(n)}`
		}
	});
}

export type Eintrag = { hash: string; groesse: number; created_at: string; schutz: boolean; benutzt: boolean };
/** Welche Dateien weg können: unbenutzte sofort, dann die ältesten ungeschützten, bis die Summe unter der Grenze liegt. */
export function zuLoeschen(liste: Eintrag[], grenze: number): string[] {
	const weg = liste.filter((d) => !d.benutzt && !d.schutz).map((d) => d.hash);
	let summe = liste.filter((d) => !weg.includes(d.hash)).reduce((n, d) => n + d.groesse, 0);
	for (const d of [...liste].filter((d) => d.benutzt && !d.schutz).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
		if (summe <= grenze) break;
		weg.push(d.hash); summe -= d.groesse;
	}
	return weg;
}

export function aufraeumen(grenze = GRENZE) {
	const liste = (db.prepare(`SELECT d.hash, d.groesse, d.created_at,
		EXISTS (SELECT 1 FROM projekte p WHERE p.hash = d.hash)
		  OR EXISTS (SELECT 1 FROM prints p JOIN figur_drucke f ON f.print_id = p.id WHERE p.datei = d.hash) AS schutz,
		EXISTS (SELECT 1 FROM prints p WHERE p.datei = d.hash) AS benutzt
		FROM dateien d`).all() as { hash: string; groesse: number; created_at: string; schutz: number; benutzt: number }[])
		.map((d) => ({ ...d, schutz: !!d.schutz, benutzt: !!d.benutzt }));
	const weg = zuLoeschen(liste, grenze);
	const loesche = db.prepare('DELETE FROM dateien WHERE hash = ?');
	for (const h of weg) {
		loesche.run(h);
		fs.rmSync(pfadVon(h), { force: true });
	}
	// Reste eines abgebrochenen Schreibvorgangs oder Dateien, die die Datenbank nicht kennt.
	const bekannt = new Set((db.prepare('SELECT hash FROM dateien').all() as { hash: string }[]).map((d) => d.hash));
	let liegen: string[] = [];
	try { liegen = fs.readdirSync(ORDNER); } catch { /* Ordner gibt es noch nicht */ }
	for (const f of liegen) {
		const m = /^([0-9a-f]{64})\.3mf(\..*\.tmp)?$/.exec(f);
		if (!m) continue;
		const alt = () => Date.now() - fs.statSync(path.join(ORDNER, f)).mtimeMs > 3_600_000;
		if (m[2] ? alt() : !bekannt.has(m[1])) fs.rmSync(path.join(ORDNER, f), { force: true });
	}
	return weg.length;
}

/** Liest aus einer Bambu-3MF, was ohne Slicen geht: Vorschaubild und, falls geslict, Gramm und Minuten aller Platten. */
export function leseProjekt(buf: Uint8Array) {
	const info = 'Metadata/slice_info.config';
	const zip = unzipSync(buf, { filter: (f) => (f.name === info || /^Metadata\/(plate_1|thumbnail)\.png$/.test(f.name)) && f.originalSize < 5_000_000 });
	const bild = zip['Metadata/plate_1.png'] ?? zip['Metadata/thumbnail.png'];
	let plan_g: number | null = null, plan_min: number | null = null;
	if (zip[info]) {
		const xml = Buffer.from(zip[info]).toString('utf8');
		const nrn = [...xml.matchAll(/key="index"\s+value="(\d+)"/g)].map((m) => Number(m[1]));
		for (const n of nrn.length ? nrn : [1]) {
			const g = leseGramm(xml, n).reduce((s, f) => s + (f.g || 0), 0), m = leseMinuten(xml, n);
			if (g) plan_g = (plan_g ?? 0) + g;
			if (m) plan_min = (plan_min ?? 0) + m;
		}
	}
	return { plan_g: plan_g === null ? null : Math.round(plan_g * 100) / 100, plan_min, bild: bild ? Buffer.from(bild) : null };
}
