import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'spulenwerk-dateien-'));
vi.stubEnv('SPULENWERK_DB', ':memory:');
vi.stubEnv('SPULENWERK_DATEIEN', ordner);
const d = await import('../src/lib/server/db.ts'), dat = await import('../src/lib/server/dateien.ts'), pr = await import('../src/lib/server/projekte.ts');
const dr = await import('../src/lib/server/drucker.ts');

const SLICE = `<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="3600"/><filament id="1" type="PLA" color="#FF7900" used_g="12.5"/></plate>
<plate><metadata key="index" value="2"/><metadata key="prediction" value="1200"/><filament id="2" type="PETG" color="#000000" used_g="4"/></plate></config>`;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const datei = (mitSlice = true, extra = '') => zipSync({ '3D/3dmodel.model': strToU8(`<model>${extra}</model>`), 'Metadata/plate_1.png': PNG, ...(mitSlice ? { 'Metadata/slice_info.config': strToU8(SLICE) } : {}) });

beforeEach(() => { d.db.exec('DELETE FROM projekte; DELETE FROM figuren; DELETE FROM prints; DELETE FROM dateien;'); dat.aufraeumen(); });

describe('Ablage', () => {
	it('legt nach Inhalt ab, doppelt kostet nichts', () => {
		const a = dat.speichere(datei()), b = dat.speichere(datei());
		expect(a).toBe(b); expect(fs.existsSync(dat.pfadVon(a))).toBe(true);
		expect((d.db.prepare('SELECT COUNT(*) AS n FROM dateien').get() as { n: number }).n).toBe(1);
		expect(() => dat.pfadVon('../etc/passwd')).toThrow();
	});
	it('löscht Unbenutztes sofort, Druckdateien erst über der Grenze, Geschütztes nie', () => {
		const e = (hash: string, created_at: string, benutzt = true, schutz = false) => ({ hash, groesse: 100, created_at, benutzt, schutz });
		expect(dat.zuLoeschen([e('a', '1', false), e('b', '2'), e('c', '3'), e('d', '0', true, true)], 250)).toEqual(['a', 'b']);
		expect(dat.zuLoeschen([e('b', '2'), e('c', '3')], 1000)).toEqual([]);
		expect(dat.zuLoeschen([e('x', '1', false, true)], 0)).toEqual([]);
	});
	it('räumt Dateien ohne Bezug weg, auch auf der Platte', () => {
		const h = dat.speichere(datei(false, 'weg'));
		fs.writeFileSync(path.join(ordner, `${'f'.repeat(64)}.3mf`), 'fremd');
		expect(dat.aufraeumen()).toBe(1);
		expect(fs.existsSync(dat.pfadVon(h))).toBe(false); expect(fs.existsSync(path.join(ordner, `${'f'.repeat(64)}.3mf`))).toBe(false);
	});
	it('macht sichere Dateinamen', () => {
		expect(dat.dateiname('../Vase "neu"\r\n.gcode.3mf')).toBe('_Vase _neu___.3mf');
		expect(dat.dateiname('')).toBe('druck.3mf'); expect(dat.dateiname('Zahnrad Ø20')).toBe('Zahnrad Ø20.3mf');
	});
	it('liest Projekte mit und ohne Slicen', () => {
		expect(dat.leseProjekt(datei())).toMatchObject({ plan_g: 16.5, plan_min: 80 });
		const roh = dat.leseProjekt(datei(false)); expect(roh.plan_g).toBeNull(); expect(roh.bild?.length).toBe(PNG.length);
	});
	it('wertet die Druckdatei je Platte aus', () => {
		expect(dr.werteDruck(datei(), 2)).toMatchObject({ min: 20, fil: [{ index: 1, typ: 'PETG', g: 4 }] });
		expect(() => dr.werteDruck(datei(false), 1)).toThrow();
	});
});

describe('Projekte', () => {
	it('aktualisiert über den Pfad und räumt die alte Fassung weg', () => {
		const p = 'C:\\Modelle\\Vase.3mf';
		const a = pr.projektAblegen({ datei: p, pfad: p, quelle: 'studio', buf: datei(false) });
		expect(a.neu).toBe(true); expect(pr.projekt(a.id)).toMatchObject({ name: 'Vase', quelle: 'studio', plan_g: null });
		expect(pr.projektAblegen({ datei: p, pfad: p, quelle: 'studio', buf: datei(false) })).toMatchObject({ id: a.id, neu: false, geaendert: false });
		const alt = pr.projekt(a.id)!.hash;
		expect(pr.projektAblegen({ datei: p, pfad: p, quelle: 'studio', buf: datei() })).toMatchObject({ id: a.id, geaendert: true });
		expect(pr.projekt(a.id)!.plan_g).toBe(16.5); expect(fs.existsSync(dat.pfadVon(alt))).toBe(false);
		expect(pr.projekte()).toHaveLength(1);
	});
	it('lehnt Nicht-3MF ab', () => {
		expect(() => pr.projektAblegen({ datei: 'x.3mf', pfad: null, quelle: 'upload', buf: strToU8('kein zip') })).toThrow(/keine 3MF/);
	});
});

