import { beforeEach, describe, expect, it, vi } from 'vitest';
import { familie, vergleicheFarbe } from '../src/lib/farbe.ts';

vi.stubEnv('SPULENWERK_DB', ':memory:');
const db = await import('../src/lib/server/db.ts');
const { anker, Fehler, farben } = await import('../src/lib/server/eingabe.ts');

const neu = { catalog_id: null, brand: 'eSUN', material: 'PLA', line: 'PLA+', color: 'Red', hexes: ['#C8102E'], net_g: 1000, tare_g: 140, location: '', price_cents: null };
const form = (o: Record<string, string>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]); return f; };

describe('Konto', () => {
	let code: string;
	beforeEach(() => { [code] = db.anlegen(neu, { kind: 'voll', g: 1000 }); });
	const rest = () => db.spule(code)!.rest;

	it('zieht Verbrauch ab', () => {
		db.verbrauche(db.spule(code)!.id, 23.6, ''); db.verbrauche(db.spule(code)!.id, 10, '');
		expect(rest()).toBe(966);
	});
	it('Wägung ersetzt alles Vorherige', () => {
		const id = db.spule(code)!.id;
		db.verbrauche(id, 500, ''); db.setzeRest(id, 'gewogen', 472); db.verbrauche(id, 72, '');
		expect(rest()).toBe(400);
		expect(db.spule(code)!.basis).toBe('gewogen');
	});
	it('wird nie negativ', () => { db.verbrauche(db.spule(code)!.id, 1200, ''); expect(rest()).toBe(0); });
	it('macht rückgängig, aber nie den Startwert', () => {
		const id = db.spule(code)!.id;
		db.verbrauche(id, 100, '');
		expect(db.rueckgaengig(id)).toBe(true); expect(rest()).toBe(1000);
		expect(db.rueckgaengig(id)).toBe(false); expect(rest()).toBe(1000);
	});
	it('legt mehrere mit eigenen Codes an', () => {
		const c = db.anlegen(neu, { kind: 'voll', g: 1000 }, 20);
		expect(new Set(c).size).toBe(20);
		expect(c.every((x) => /^[2-9A-Z]{4}$/.test(x))).toBe(true);
	});
	it('findet Codes auch kleingeschrieben', () => expect(db.spule(code.toLowerCase())?.code).toBe(code));
	it('löscht samt Buchungen', () => { const id = db.spule(code)!.id; db.loeschen(code); expect(db.buchungen(id)).toEqual([]); });
});

describe('Eingabe', () => {
	it('rechnet brutto minus leer', () => expect(anker(form({ art: 'gewogen', brutto: '612,4' }), 1000, 140)).toEqual({ kind: 'gewogen', g: 472 }));
	it('lehnt unplausibles Gewicht ab', () => {
		expect(() => anker(form({ art: 'gewogen', brutto: '100' }), 1000, 140)).toThrow(Fehler);
		expect(() => anker(form({ art: 'gewogen', brutto: '1400' }), 1000, 140)).toThrow(Fehler);
		expect(() => anker(form({ art: 'gewogen', brutto: 'abc' }), 1000, 140)).toThrow(Fehler);
	});
	it('lässt nur echte Hexfarben durch', () => {
		expect(farben(form({ hexes: '#ff0000,#00ff00' }))).toEqual(['#FF0000', '#00FF00']);
		expect(() => farben(form({ hexes: 'red;background:url(x)' }))).toThrow(Fehler);
	});
});

describe('Farbe', () => {
	it.each([
		['#E4002B', 'Rot'], ['#C8102E', 'Rot'], ['#FF6A13', 'Orange'], ['#F4EE2A', 'Gelb'], ['#FEC600', 'Gelb'], ['#00AE42', 'Grün'], ['#009BD8', 'Blau'],
		['#0A2989', 'Blau'], ['#5E43B7', 'Lila'], ['#EC008C', 'Pink'], ['#F55A74', 'Pink'], ['#6F5034', 'Braun'],
		['#FFFFFF', 'Weiß'], ['#8E9089', 'Grau'], ['#000000', 'Schwarz'], ['#151819', 'Schwarz']
	])('%s ist %s', (h, f) => expect(familie([h])).toBe(f));
	it('sortiert stabil', () => expect([['#000000'], ['#E4002B'], ['#0A2989']].sort(vergleicheFarbe)[0]).toEqual(['#E4002B']));
});
