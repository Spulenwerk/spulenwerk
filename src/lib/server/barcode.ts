import fs from 'node:fs';
import path from 'node:path';
import { APP } from './pfade.ts';
import { db } from './db.ts';
import { ausKatalog } from './vorschlag.ts';
import { ean } from '../ean.ts';
import type { Vorschlag } from '../typen.ts';

const dir = path.join(APP, 'katalog');
const bekannt: Record<string, [string, string, number][]> = JSON.parse(fs.readFileSync(path.join(dir, 'barcodes.json'), 'utf8'));

/** Treffer zu einem Barcode. Selbst Gelerntes gewinnt. Mehrere, wenn der Katalog nicht eindeutig ist. */
export function suche(roh: string): Vorschlag[] {
	const c = ean(roh);
	if (!c) return [];
	const r = db.prepare('SELECT angaben FROM barcodes WHERE code = ?').get(c) as { angaben: string } | undefined;
	if (r) return [JSON.parse(r.angaben)];
	return (Object.hasOwn(bekannt, c) ? bekannt[c] : []).map(([m, f, g]) => ausKatalog(m, f, g)).filter((x) => x !== null);
}

export function lerne(roh: string, v: Vorschlag) {
	const c = ean(roh);
	if (!c) return;
	const { brand, material, line, color, hexes, net_g, tare_g, catalog_id } = v;
	db.prepare('INSERT INTO barcodes (code, angaben) VALUES (?, ?) ON CONFLICT (code) DO UPDATE SET angaben = excluded.angaben')
		.run(c, JSON.stringify({ brand, material, line, color, hexes, net_g, tare_g, catalog_id }));
}
