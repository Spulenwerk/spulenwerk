import { describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const { lesePlatte, pauseLage } = await import('../src/lib/server/pause.ts');

// Aufbau wie aus Bambu Studio: Schichtwechsel, danach die Pause der neuen Schicht.
const gcode = (n: number, pausen: number[]) => Array.from({ length: n }, (_, i) => `; CHANGE_LAYER\nM73 L${i + 1}\nM991 S0 P${i} ;notify layer change\n${pausen.includes(i + 1) ? '\n; PAUSE_PRINTING\nM400 U1\n' : ''}${'G1 X10.123 Y20.456 E.03\n'.repeat(2000 + (i % 7))}`).join('') + '; machine_pause_gcode = M400 U1\n';
const datei = (g: Record<number, string>) => zipSync({ 'Metadata/slice_info.config': strToU8('<config/>'), ...Object.fromEntries(Object.entries(g).map(([n, t]) => [`Metadata/plate_${n}.gcode`, strToU8(t)])) }, { level: 1 });
const druck = (name: string, pausen: string) => ({ id: 7, name, pausen });
const lage = (zustand: string, schicht: number, stufe: number | null = 0) => ({ zustand, schicht, stufe });

const lesePausen = async (f: Uint8Array, n: number) => (await lesePlatte(f, n)).pausen;
describe('Pausen aus der Druckdatei', () => {
	it('findet die Schichten der richtigen Platte', async () => {
		const f = datei({ 1: gcode(41, [21]), 2: gcode(30, [3, 12]) });
		expect(await lesePausen(f, 1)).toEqual([21]);
		expect(await lesePausen(f, 2)).toEqual([3, 12]);
		expect(await lesePausen(f, 3)).toEqual([]);
	});
	it('meldet keine, wenn keine da ist', async () => expect(await lesePausen(datei({ 1: gcode(10, []) }), 1)).toEqual([]));
});

describe('Lage', () => {
	const d = druck('NFC_Keychain', '21,30');
	it('kündigt die nächste an', () => {
		expect(pauseLage(d, lage('RUNNING', 16))).toMatchObject({ art: 'kommt', titel: 'NFC-Tag einlegen in Schicht 21', text: 'noch 5 Schichten', zeile: 'NFC-Tag in Schicht 21, noch 5' });
		expect(pauseLage(d, lage('RUNNING', 20))!.text).toBe('noch 1 Schicht');
		expect(pauseLage(d, lage('RUNNING', 21))!.titel).toContain('30');
		expect(pauseLage(d, lage('RUNNING', 30))).toBeNull();
	});
	it('lässt sich beim Vorbereiten nicht von der alten Schicht täuschen', () => expect(pauseLage(d, lage('PREPARE', 316))!.titel).toContain('21'));
	it('erkennt die geplante Pause an Schicht oder Meldung', () => {
		expect(pauseLage(d, lage('PAUSE', 21, 255))).toMatchObject({ art: 'einlegen', titel: 'Jetzt NFC-Tag einlegen' });
		expect(pauseLage(druck('Herz', ''), lage('PAUSE', 6, 30))).toMatchObject({ art: 'einlegen', titel: 'Geplante Pause' });
	});
	it('trennt eigene und ungeplante Pausen', () => {
		expect(pauseLage(d, lage('PAUSE', 21, 16))!.art).toBe('selbst');
		expect(pauseLage(d, lage('PAUSE', 21, 6))).toMatchObject({ art: 'halt', text: 'Das Filament ist leer. Schau am Drucker nach.' });
		expect(pauseLage(d, lage('PAUSE', 9, null))!.art).toBe('halt');
	});
	it('schweigt ohne Druck und ohne Verbindung', () => { expect(pauseLage(null, lage('PAUSE', 1))).toBeNull(); expect(pauseLage(d, lage('', 0))).toBeNull(); });
});
