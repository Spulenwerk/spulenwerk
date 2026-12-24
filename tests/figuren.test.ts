import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const d = await import('../src/lib/server/db.ts'), w = await import('../src/lib/server/werkstatt.ts'), k = await import('../src/lib/server/figuren.ts');
let nr = 0;
/** 60-Minuten-Druck mit 100 g. */
const druck = (preis: number | null, ende = 'FINISH', mitGramm = true) => {
	const s = d.spule(d.anlegen({ catalog_id: null, brand: 'eSUN', material: 'PLA', line: 'PLA+', color: 'Rot', hexes: ['#FF0000'], net_g: 1000, tare_g: null, location: '', price_cents: preis }, { kind: 'voll', g: 1000 })[0])!;
	const job = { task_id: `k${++nr}`, subtask_name: 'Dose' };
	w.slotsMelden([{ slot: '0-0', leer: false, typ: 'PLA', farbe: '', uuid: null }]); w.zuordnen('0-0', s.id);
	const id = w.druckBeginnt(job)!;
	if (mitGramm) w.druckFilamente(id, [{ index: 0, typ: 'PLA', farbe: '', g: 100 }], ['0-0']);
	w.druckStand({ ...job, gcode_state: 'RUNNING', mc_percent: 50 }); w.druckStand({ ...job, gcode_state: ende });
	d.db.prepare("UPDATE prints SET started_at='2026-01-01T10:00:00.000Z', ended_at='2026-01-01T11:00:00.000Z' WHERE id=?").run(id);
	return id;
};
const neu = (x = {}) => k.figurAnlegen({ nummer: '001', name: 'Dose', preis_cents: 2000, plan_g: null, plan_min: null, arbeit_min: 10, extra_cents: 100, ...x });
beforeEach(() => d.db.exec('DELETE FROM figuren; DELETE FROM prints; DELETE FROM slots; DELETE FROM spools; DELETE FROM einstellungen;'));

describe('Kalkulation', () => {
	it('rechnet aus echten Drucken, Fehldruck inklusive', () => {
		const f = neu(); expect(k.figur(f)!.kalk).toMatchObject({ quelle: null, kosten: null });
		k.druckZuordnen(f, druck(2000), 2, 2); k.druckZuordnen(f, druck(2000, 'FAILED'), 2, 0);
		const x = k.figur(f)!.kalk; // 150 g, 2 Std. auf 2 gute Stücke
		expect(x.posten.map((p) => Math.round(p.cent))).toEqual([150, 5, 30, 250, 100]);
		expect(x.kosten).toBeCloseTo(535.0, 0); expect(x.vorschlag).toBe(1000); // (535+50)/0,6 = 975
		expect(x.gewinn).toBeCloseTo(2000 * 0.9 - 50 - x.kosten!); expect(k.figur(f)!.bestand).toBe(2);
	});
	it('nimmt Planwerte, solange nichts gelungen ist', () => {
		const f = neu({ plan_g: 90, plan_min: 54 }); k.druckZuordnen(f, druck(2000, 'FAILED'), 1, 0);
		const x = k.figur(f)!.kalk; expect(x.quelle).toBe('geplant'); expect(x.posten[0].cent).toBeCloseTo(200); expect(x.posten[2].cent).toBeCloseTo(30);
	});
	it('Ersatzpreis ohne Spulenpreis, Drucke ohne Gramm bleiben draußen', () => {
		const f = neu(); k.druckZuordnen(f, druck(null), 1, 1); k.druckZuordnen(f, druck(2000, 'FINISH', false), 5, 5);
		expect(k.figur(f)!.kalk).toMatchObject({ ohnePreis: true, ohneGramm: 1, gut: 6 }); expect(k.figur(f)!.kalk.posten[0].cent).toBeCloseTo(200);
	});
	it('kein Preis, kein Gewinn', () => { const f = neu({ preis_cents: null, plan_g: 10, plan_min: 10 }); expect(k.figur(f)!.kalk).toMatchObject({ gewinn: null, marge: null }); });
});
describe('Lager', () => {
	it('verkauft nur, was da ist, und lässt sich zurücknehmen', () => {
		const f = neu({ plan_g: 10, plan_min: 10 }), p = druck(2000); k.druckZuordnen(f, p, 3, 3);
		expect(k.bewegen(f, 'verkauft', 4, 2000)).toBe(false); expect(k.bewegen(f, 'verkauft', 2, 2000)).toBe(true);
		expect(k.figur(f)).toMatchObject({ bestand: 1, verkauft: 2, erloes: 4000 });
		expect(k.druckLoesen(f, p)).toBe(false); expect(k.figur(f)!.drucke).toHaveLength(1);
		expect(k.bewegungLoeschen(f, k.figur(f)!.bewegungen[0].id)).toBe(true); expect(k.druckLoesen(f, p)).toBe(true); expect(k.figur(f)!.bestand).toBe(0);
	});
	it('ein Druck gehört nur zu einer Figur', () => { const a = neu(), b = neu(), p = druck(1); expect(k.freieDrucke()).toHaveLength(1); expect(k.druckZuordnen(a, p, 1, 1)).toBe(true); expect(k.druckZuordnen(b, p, 1, 1)).toBe(false); expect(k.freieDrucke()).toHaveLength(0); });
	it('prüft Annahmen', () => { const f = new FormData(); f.set('gebuehr', '60'); f.set('gewinn', '40'); expect(() => k.leseAnnahmen(f)).toThrow('unter 100'); });
});
