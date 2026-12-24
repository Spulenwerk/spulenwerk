import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { expect, it, vi } from 'vitest';
const o = fs.mkdtempSync(path.join(os.tmpdir(), 'spulenwerk-studio-')), conf = path.join(o, 'BambuStudio.conf'), tmp = path.join(o, 'bamboo_model');
vi.stubEnv('SPULENWERK_DB', ':memory:'); vi.stubEnv('SPULENWERK_DATEIEN', path.join(o, 'dateien'));
vi.stubEnv('SPULENWERK_STUDIO_CONF', conf); vi.stubEnv('SPULENWERK_STUDIO_TEMP', tmp); vi.stubEnv('SPULENWERK_STUDIO_TITEL', '* Vase - BambuStudio 2.4'); vi.stubEnv('SPULENWERK_TRAY', '1');
const s = await import('../src/lib/server/studio.ts'), { projekte } = await import('../src/lib/server/projekte.ts'), { slices } = await import('../src/lib/server/slices.ts'), { setze } = await import('../src/lib/server/einstellungen.ts');

it('übernimmt gespeicherte Projekte einmal und nach Änderungen erneut', () => {
	const p = path.join(o, 'Vase.3mf'), alt = (n: number) => { fs.writeFileSync(p, zipSync({ x: strToU8('y'.repeat(n)) }, { level: 0 })); fs.utimesSync(p, 1000 + n, 1000 + n); };
	fs.writeFileSync(conf, `${JSON.stringify({ recent_projects: { '01': p, '02': path.join(o, 'weg.3mf'), '03': 5 } })}\n# MD5 checksum abc`);
	expect(s.studioAn()).toBe(false); setze('studio', '1'); expect(s.studioAn()).toBe(true); // erst mit Zustimmung
	alt(1); s.projekteHolen(); expect(projekte()).toMatchObject([{ name: 'Vase', quelle: 'studio' }]);
	const h = projekte()[0].hash; s.projekteHolen(); expect(projekte()).toHaveLength(1);
	alt(2); s.projekteHolen(); expect(projekte()).toHaveLength(1); expect(projekte()[0].hash).not.toBe(h);
	fs.writeFileSync(p, 'x'); s.projekteHolen(); expect(projekte()).toHaveLength(1); // gerade erst geschrieben: warten
});
it('liest eine geslicte Platte, sobald sie fertig geschrieben ist, und meldet sie einmal', async () => {
	const m = path.join(tmp, 'Wed', '10_20_30#4711#1', 'Metadata'), f = path.join(m, '.4711.0.gcode'), aus = vi.spyOn(console, 'log').mockImplementation(() => {});
	fs.mkdirSync(m, { recursive: true });
	fs.writeFileSync(f, `; total layer number: 5\n; total filament weight [g] : 9.40\n; filament: 1\n; filament_colour = #191919\n; filament_type = PLA\n${'G1 X1 Y1 E1\n'.repeat(200)}`);
	await s.slicesHolen(); expect(slices()).toHaveLength(0); // beim ersten Blick nur gemerkt
	await s.slicesHolen(); expect(slices()).toMatchObject([{ name: 'Vase', schichten: 5 }]);
	await s.slicesHolen(); expect(aus.mock.calls.filter(([x]) => String(x).startsWith('@MELDUNG\tVor dem Druck'))).toHaveLength(1);
	aus.mockRestore();
});
it('liest den Namen aus dem Fenstertitel', () => { expect(s.nameAusTitel('* Mein Teil - Bambu Studio')).toBe('Mein Teil'); expect(s.nameAusTitel('Dose')).toBe('Dose'); });
