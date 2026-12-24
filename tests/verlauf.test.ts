import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const d = await import('../src/lib/server/db.ts'), w = await import('../src/lib/server/werkstatt.ts'), v = await import('../src/lib/server/verlauf.ts');
const { leseWerte, leseFehler, leseMinuten } = await import('../src/lib/server/bambu.ts');
const f = await import('../src/lib/server/frage.ts'), { setze } = await import('../src/lib/server/einstellungen.ts');

const spule = (preis: number | null = 2000, g = 1000, line = 'PLA+') => d.spule(d.anlegen({ catalog_id: null, brand: 'eSUN', material: 'PLA', line, color: 'Rot', hexes: ['#FF0000'], net_g: 1000, tare_g: null, location: '', price_cents: preis }, { kind: 'voll', g })[0])!;
let nr = 0;
const druck = (s: { id: number }, g: number, ende = 'FINISH') => {
	const job = { task_id: `v${++nr}`, subtask_name: 'Vase' };
	w.slotsMelden([{ slot: '0-0', leer: false, typ: 'PLA', farbe: '', uuid: null }]); w.zuordnen('0-0', s.id);
	const id = w.druckBeginnt(job)!;
	w.druckFilamente(id, [{ index: 0, typ: 'PLA', farbe: '', g }], ['0-0']);
	w.druckStand({ ...job, gcode_state: 'RUNNING', mc_percent: 50 }); w.druckStand({ ...job, gcode_state: ende });
	return w.druckNr(id)!;
};
beforeEach(() => d.db.exec('DELETE FROM prints; DELETE FROM slots; DELETE FROM spools; DELETE FROM messwerte; DELETE FROM einstellungen;'));

describe('Meldungen', () => {
	it('liest Werte des P2S', () => {
		expect(leseWerte({ nozzle_temper: 144, bed_temper: 55, device: { ctc: { info: { temp: (45 << 16) | 30 } } }, ams: { ams: [{ humidity_raw: '31', temp: '28.9' }] } })).toEqual({ duese: 144, bett: 55, kammer: 30, feuchte: 31, amsTemp: 28.9 });
		expect(leseWerte({})).toEqual({ duese: null, bett: null, kammer: null, feuchte: null, amsTemp: null });
	});
	it('zeigt Fehlercodes', () => { expect(leseFehler({ hms: [{ attr: 0x05010400, code: 0x00030002 }], print_error: 0 })).toEqual(['0501-0400-0003-0002']); expect(leseFehler({ hms: [] })).toEqual([]); });
	it('liest die geplante Zeit', () => expect(leseMinuten('<plate><metadata key="index" value="1"/><metadata key="prediction" value="1424"/></plate>', 1)).toBe(24));
});
describe('Messwerte', () => {
	const m = { duese: 200, bett: 55, kammer: 30, feuchte: 31, amsTemp: 28 };
	it('misst beim Drucken minütlich, sonst seltener', () => {
		const t = 2_000_000_000;
		v.messen(m, true, t); v.messen(m, true, t + 30); v.messen(m, true, t + 60); v.messen(m, false, t + 120); v.messen(m, false, t + 700);
		expect(v.messwerte(t - 1, t + 1000).map((x) => x.t)).toEqual([t, t + 60, t + 700]);
	});
});
describe('Auswertung', () => {
	it('rechnet Kosten und Verbrauch', () => {
		const s = spule();
		expect(v.kosten(druck(s, 100))).toEqual({ cent: 200, vollstaendig: true });
		druck(s, 100, 'FAILED');
		expect(v.statistik()).toMatchObject({ gesamt: 150, cent: 300, drucke: 2, abgebrochen: 1, material: [{ name: 'PLA', g: 150 }] });
		expect(v.statistik().monate).toHaveLength(12); expect(v.statistik().monate[11].g).toBe(150);
	});
	it('ohne Preis keine Kosten', () => expect(v.kosten(druck(spule(null), 100))).toBeNull());
	it('kommt ohne Daten klar', () => expect(v.statistik()).toMatchObject({ gesamt: 0, drucke: 0, abgebrochen: 0 }));
	it('Nachkaufen zählt gleiche Spulen zusammen', () => {
		const a = spule(null, 100); expect(v.nachkaufen(d.alleSpulen())).toHaveLength(1);
		spule(null, 900); expect(v.nachkaufen(d.alleSpulen())).toHaveLength(0);
		const c = spule(null, 500, 'PETG'); d.archivieren(c.id, true); d.archivieren(a.id, true);
		expect(v.nachkaufen(d.alleSpulen()).map((x) => [x.spule.line, x.rest])).toEqual([['PETG', 0]]);
	});
});
describe('Wartung', () => {
	it('wird nach Tagen fällig und lässt sich abhaken', () => {
		const spaeter = Date.now() + 31 * 86400_000, platte = () => v.wartung(spaeter)[0];
		expect(v.wartung()[0].faellig).toBe(false); expect(platte().faellig).toBe(true);
		expect(v.wartungErledigt(platte().id)).toBe(true); expect(v.wartungErledigt(999)).toBe(false);
	});
	it('wird nach Druckstunden fällig', () => {
		druck(spule(), 5); d.db.prepare("UPDATE prints SET started_at = '2026-01-01T00:00:00.000Z', ended_at = '2026-01-02T18:00:00.000Z'").run();
		expect(v.druckstunden()).toBeCloseTo(42); expect(v.wartung()[0].faellig).toBe(true);
		v.wartungErledigt(v.wartung()[0].id); expect(v.wartung()[0].faellig).toBe(false);
	});
	it('zählt schleifendes Filament an der Düse', () => { druck(spule(null, 1000, 'PLA-CF'), 30); druck(spule(), 70); expect(v.duese()).toMatchObject({ g: 100, schleifend: 30 }); v.dueseNeu(); expect(v.duese().g).toBe(0); });
});
describe('Vorschaubild', () => {
	it('nimmt nur echte PNG', () => { const x = druck(spule(), 1); v.merkeBild(x.id, new Uint8Array([60, 115, 118, 103]), null); expect(v.bild(x.id)).toBeNull(); v.merkeBild(x.id, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]), 24); expect(v.bild(x.id)).toHaveLength(5); expect(w.druckNr(x.id)!.plan_min).toBe(24); });
});
describe('Fragen', () => {
	it('schickt den Bestand und liest die Antwort', async () => {
		const s = spule(); let body: any;
		setze('openai_key', 'sk-test');
		vi.stubGlobal('fetch', async (_u: string, o: RequestInit) => { body = JSON.parse(String(o.body)); return Response.json({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: `Rot (${s.code})` }] }] }); });
		expect(await f.frage('Welches Rot?', [{ frage: 'a', antwort: 'b' }])).toBe(`Rot (${s.code})`);
		expect(body).toMatchObject({ store: false }); expect(body.instructions).toContain(s.code); expect(body.input).toHaveLength(3);
		vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
		await expect(f.frage('x', [])).rejects.toThrow('lehnt den Schlüssel ab');
		vi.stubGlobal('fetch', async () => { throw new Error('netz sk-test'); });
		await expect(f.frage('x', [])).rejects.toThrow('nicht erreichbar');
		vi.unstubAllGlobals();
	});
});
