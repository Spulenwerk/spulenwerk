import { beforeEach, describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const d = await import('../src/lib/server/db.ts');
const { ampel, leseLizenz } = await import('../src/lib/server/lizenz.ts');
const { projektAblegen, projekte, erlaubnisSetzen, lizenzenNachlesen } = await import('../src/lib/server/projekte.ts');
const { kalkuliere, annahmen } = await import('../src/lib/server/figuren.ts');

const modell = (kopf: string, dick = 0) => zipSync({ 'Metadata/x.config': strToU8('x'), '3D/3dmodel.model': strToU8(`<model>${kopf}<resources>${'<vertex x="1.234"/>'.repeat(dick)}</resources></model>`) });
const meta = (l: string, n = 'Eva &amp;amp; Co') => `<metadata name="Designer">${n}</metadata>\r\n<metadata name="License">${l}</metadata>`;
const a = (lizenz: string | null, erlaubnis = 0) => ampel({ lizenz, designer: 'Eva', erlaubnis }).farbe;
beforeEach(() => d.db.exec('DELETE FROM projekte; DELETE FROM slots; DELETE FROM spools;'));

describe('Lizenz', () => {
	it('steht im Kopf, auch bei großen Modellen', () => {
		expect(leseLizenz(modell(meta('BY-NC-SA'), 200_000))).toEqual({ lizenz: 'BY-NC-SA', designer: 'Eva & Co' });
		expect(leseLizenz(modell(''))).toEqual({ lizenz: '', designer: '' });
		expect(leseLizenz(new Uint8Array([1, 2, 3]))).toEqual({ lizenz: '', designer: '' });
	});
	it('ordnet ein', () => {
		expect(['CC0', 'BY', 'CC BY 4.0', 'BY-SA', 'BY-ND', 'BY-NC', 'BY-NC-SA', 'CC-BY-NC-ND', 'Standard Digital File License', '', null].map((l) => a(l))).toEqual(['gruen', 'gruen', 'gruen', 'gruen', 'gruen', 'rot', 'rot', 'rot', 'gelb', 'offen', 'offen']);
		expect(a('BY-NC', 1)).toBe('gruen');
	});
	it('kommt ins Projekt, wird bei alten nachgelesen und lässt sich überstimmen', async () => {
		const { id } = projektAblegen({ datei: 'a.3mf', pfad: 'a', quelle: 'studio', buf: modell(meta('CC0')) });
		expect(projekte()[0]).toMatchObject({ lizenz: 'CC0', designer: 'Eva & Co', erlaubnis: 0 });
		d.db.exec('UPDATE projekte SET lizenz = NULL'); await lizenzenNachlesen(); expect(projekte()[0].lizenz).toBe('CC0');
		expect(erlaubnisSetzen(id, true)).toBe(true);
	});
});

describe('Gewinn je Druckstunde', () => {
	const f = (preis_cents: number | null) => ({ id: 1, nummer: '', name: '', preis_cents, plan_g: 165, plan_min: 546, arbeit_min: 15, extra_cents: 100 });
	it('rechnet mit eigenem Preis, sonst mit dem Vorschlag', () => {
		const v = kalkuliere(f(null), [], annahmen()), e = kalkuliere(f(v.vorschlag! * 2), [], annahmen());
		expect(v.gewinn).toBeNull(); expect(v.jeStunde).toBeGreaterThan(0);
		expect(e.jeStunde).toBeCloseTo(e.gewinn! / (e.min! / 60)); expect(e.jeStunde!).toBeGreaterThan(v.jeStunde!);
	});
});
