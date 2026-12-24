import fs from 'node:fs';
import path from 'node:path';
import { APP } from './pfade.ts';
import type { KatalogLinie } from '#lib/typen.ts';

const dir = path.join(APP, 'katalog');
export const marken: { id: string; name: string }[] = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));

export function linien(id: string): KatalogLinie[] | null {
	if (!marken.some((m) => m.id === id)) return null; // nur bekannte IDs werden zu Dateinamen
	return JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8'));
}
