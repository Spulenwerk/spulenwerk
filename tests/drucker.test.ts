import { beforeEach, describe, expect, it, vi } from 'vitest';
import { darfLaden, leseGramm, leseSlots, leseZuordnung, platte } from '../src/lib/server/bambu.ts';

vi.stubEnv('SPULENWERK_DB', ':memory:');
const d = await import('../src/lib/server/db.ts');
const w = await import('../src/lib/server/werkstatt.ts');

const neu = { catalog_id: null, brand: 'eSUN', material: 'PLA', line: 'PLA+', color: 'Schwarz', hexes: ['#161616'], net_g: 1000, tare_g: 140, location: '', price_cents: null };
const U = 'A'.repeat(32), NULL = '0'.repeat(32);
const ohne = (slot: string, farbe = '#161616') => ({ slot, leer: false, typ: 'PLA', farbe, uuid: null });
const mitChip = (slot: string, uuid = U) => ({ slot, leer: false, typ: 'PLA', farbe: '#FFFFFF', uuid });
const leer = (slot: string) => ({ slot, leer: true, typ: '', farbe: '', uuid: null });
const spule = () => d.spule(d.anlegen(neu, { kind: 'voll', g: 1000 })[0])!;
const rest = (id: number) => d.alleSpulen().find((s) => s.id === id)!.rest;
const steckt = (s: string) => w.slots().find((x) => x.slot === s)?.spool_id ?? null;
let nr = 0;
const los = (g: [number, string][], vorab = 'RUNNING') => {
	const job = { task_id: String(++nr), subtask_name: 'Test' };
	const id = w.druckBeginnt(job)!;
	w.druckFilamente(id, g.map(([x], i) => ({ index: i, typ: 'PLA', farbe: '', g: x })), g.map(([, s]) => s));
	if (vorab) w.druckStand({ ...job, gcode_state: vorab, mc_percent: 40 });
	return { id, stand: (gcode_state: string, mc_percent = 0) => w.druckStand({ ...job, gcode_state, mc_percent }) };
};

beforeEach(() => d.db.exec('DELETE FROM prints; DELETE FROM slots; DELETE FROM spools;'));

describe('Nachrichten lesen', () => {
	const status = { ams: { tray_exist_bits: 'b', ams: [{ id: '0', tray: [
		{ id: '0', tray_type: 'PLA', tray_color: '161616FF', tray_uuid: NULL }, { id: '1', tray_type: 'PLA', tray_color: 'FFFFFFFF', tray_uuid: U }, { id: '2' }, { id: '3', tray_type: 'PLA', tray_color: 'F95D73FF', tray_uuid: NULL }] }] } };
	it('liest die vier Slots', () => expect(leseSlots(status)).toMatchObject([ohne('0-0'), mitChip('0-1'), leer('0-2'), ohne('0-3', '#F95D73')]));
	it('übergeht unvollständige Meldungen', () => { expect(leseSlots({})).toBeNull(); expect(leseSlots({ ams: { ams_status: 1 } })).toBeNull(); });
	it('ordnet Farben den Slots zu', () => {
		expect(leseZuordnung({ ams_mapping: [0, 1], ams_mapping2: [{ ams_id: 0, slot_id: 0 }, { ams_id: 0, slot_id: 1 }] })).toEqual(['0-0', '0-1']);
		expect(leseZuordnung({ ams_mapping: [-1, 5, 254] })).toEqual([null, '1-1', 'ext']);
		expect(leseZuordnung({ ams_mapping: [-1, 2], ams_mapping2: [{ ams_id: 255, slot_id: 255 }, { ams_id: 0, slot_id: 2 }] })).toEqual([null, '0-2']);
		expect(leseZuordnung({ use_ams: false })[0]).toBe('ext');
	});
	const xml = (n: number, g: string) => `<plate><metadata key="index" value="${n}"/><filament id="1" type="PLA" color="#161616" used_m="0.39" used_g="${g}" /><filament id="3" type="PLA" color="#FFFFFF" used_g="4.41"/></plate>`;
	it('findet Gramm der richtigen Platte', () => {
		const x = `<config>${xml(1, '9')}${xml(2, '1.17')}</config>`;
		expect(leseGramm(x, 2)).toEqual([{ index: 0, typ: 'PLA', farbe: '#161616', g: 1.17 }, { index: 2, typ: 'PLA', farbe: '#FFFFFF', g: 4.41 }]);
		expect(leseGramm(x, 3)).toEqual([]);
		expect(platte({ param: 'Metadata/plate_2.gcode' })).toBe(2);
	});
	it('lädt nur von Bambu', () => {
		expect(darfLaden('https://or-cloud-upload-prod.s3-accelerate.amazonaws.com/x.3mf?y')).toBe(true);
		for (const u of ['http://a.amazonaws.com/x', 'https://amazonaws.com.evil.de/', 'https://192.168.178.6/', 'file:///etc/passwd', 'ftp://x', '']) expect(darfLaden(u)).toBe(false);
	});
});

describe('Slots', () => {
	it('merkt sich den Chip', () => {
		const s = spule();
		w.slotsMelden([mitChip('0-1')]); expect(steckt('0-1')).toBeNull();
		w.zuordnen('0-1', s.id);
		w.slotsMelden([leer('0-1')]); expect(steckt('0-1')).toBeNull();
		w.slotsMelden([leer('0-1'), mitChip('0-2')]); expect(steckt('0-2')).toBe(s.id);
	});
	it('vergisst Spulen ohne Chip beim Rausziehen, bietet sie aber wieder an', () => {
		const s = spule();
		w.slotsMelden([ohne('0-0')]); w.zuordnen('0-0', s.id);
		w.slotsMelden([ohne('0-0')]); expect(steckt('0-0')).toBe(s.id);
		w.slotsMelden([leer('0-0')]); w.slotsMelden([ohne('0-0')]);
		expect(steckt('0-0')).toBeNull(); expect(w.slots()[0].vorige_id).toBe(s.id);
	});
	it('behält die Spule, wenn das AMS Material und Farbe kurz nicht kennt', () => {
		const s = spule(), stumm = { ...ohne('0-3'), typ: '', farbe: '' };
		w.slotsMelden([ohne('0-3')]); w.zuordnen('0-3', s.id);
		w.slotsMelden([stumm]); expect(steckt('0-3')).toBe(s.id);
		w.slotsMelden([ohne('0-3')]); expect(steckt('0-3')).toBe(s.id);
		w.slotsMelden([stumm]); w.slotsMelden([ohne('0-3', '#123456')]); expect(steckt('0-3')).toBeNull(); // danach andere Farbe: andere Spule
	});
	it('eine Spule steckt nur in einem Slot', () => {
		const s = spule();
		w.slotsMelden([ohne('0-0'), ohne('0-3')]); w.zuordnen('0-0', s.id); w.zuordnen('0-3', s.id);
		expect(steckt('0-0')).toBeNull(); expect(steckt('0-3')).toBe(s.id);
	});
	it('fremder Chip verdrängt die Zuordnung', () => {
		const s = spule();
		w.slotsMelden([mitChip('0-1')]); w.zuordnen('0-1', s.id);
		w.slotsMelden([mitChip('0-1', 'B'.repeat(32))]); expect(steckt('0-1')).toBeNull();
	});
	it('aufgebrauchte Spule verlässt den Slot', () => {
		const s = spule();
		w.slotsMelden([ohne('0-0')]); w.zuordnen('0-0', s.id); d.archivieren(s.id, true);
		expect(steckt('0-0')).toBeNull(); expect(w.zuordnen('0-0', s.id)).toBe(false);
	});
	it('lehnt unbekannte Slots ab, kennt aber die externe Spule', () => { const s = spule(); expect(w.zuordnen('9-9', s.id)).toBe(false); expect(w.zuordnen('ext', s.id)).toBe(true); });
});

describe('Drucke', () => {
	let a: ReturnType<typeof spule>, b: ReturnType<typeof spule>;
	beforeEach(() => { a = spule(); b = spule(); w.slotsMelden([ohne('0-0'), ohne('0-1')]); w.zuordnen('0-0', a.id); w.zuordnen('0-1', b.id); });

	it('bucht am Ende genau einmal ab', () => {
		const j = los([[100, '0-0'], [40, '0-1']]);
		expect(rest(a.id)).toBe(1000);
		j.stand('FINISH'); j.stand('FINISH'); j.stand('IDLE');
		expect([rest(a.id), rest(b.id)]).toEqual([900, 960]);
	});
	it('schätzt Abbrüche nach Fortschritt', () => { const j = los([[100, '0-0']]); j.stand('FAILED', 40); expect(rest(a.id)).toBe(960); });
	it('pausiert und läuft weiter', () => { const j = los([[100, '0-0']]); j.stand('PAUSE', 50); j.stand('RUNNING', 60); j.stand('FINISH'); expect(rest(a.id)).toBe(900); });
	it('Endzustand des vorigen Drucks zählt nicht', () => { const j = los([[100, '0-0']], ''); j.stand('FINISH'); expect(rest(a.id)).toBe(1000); j.stand('RUNNING', 1); j.stand('FINISH'); expect(rest(a.id)).toBe(900); });
	it('gleicher Auftrag doppelt gemeldet', () => { const job = { task_id: 'x1', subtask_name: 'T' }; expect(w.druckBeginnt(job)).not.toBeNull(); expect(w.druckBeginnt(job)).toBeNull(); });
	it('Gramm kommen erst nach dem Druckende', () => {
		const job = { task_id: 'x2' }, id = w.druckBeginnt(job)!;
		w.druckStand({ ...job, gcode_state: 'RUNNING', mc_percent: 9 }); w.druckStand({ ...job, gcode_state: 'FINISH' });
		w.druckFilamente(id, [{ index: 0, typ: 'PLA', farbe: '', g: 5 }], ['0-0']);
		expect(rest(a.id)).toBe(995);
	});
	it('Spule gilt vom Druckstart, auch wenn der Slot währenddessen leer läuft', () => { const j = los([[100, '0-0']]); w.slotsMelden([leer('0-0')]); j.stand('FINISH'); expect(rest(a.id)).toBe(900); });
	it('ohne Zuordnung bleibt der Posten offen und lässt sich nachbuchen', () => {
		w.zuordnen('0-0', null);
		const j = los([[100, '0-0']]); j.stand('FINISH');
		const f = w.offeneDrucke()[0].filamente[0];
		expect(w.nachbuchen(f.id, a.id)).toBe('gebucht'); expect(rest(a.id)).toBe(900);
		expect(w.nachbuchen(f.id, a.id)).toBeNull(); expect(rest(a.id)).toBe(900); expect(w.offeneDrucke()).toEqual([]);
	});
	it('zieht nichts ab, was danach schon gewogen wurde', () => {
		w.zuordnen('0-0', null);
		const j = los([[100, '0-0']]); j.stand('FINISH');
		d.db.prepare("UPDATE prints SET ended_at = '2020-01-01T00:00:00.000Z'").run();
		expect(w.nachbuchen(w.offeneDrucke()[0].filamente[0].id, a.id)).toBe('gewogen'); expect(rest(a.id)).toBe(1000);
	});
	it('zurückgenommene Buchung wird nicht wieder gebucht', () => { const j = los([[100, '0-0']]); j.stand('FINISH'); d.rueckgaengig(a.id); j.stand('FINISH'); expect(rest(a.id)).toBe(1000); expect(w.offeneDrucke()).toEqual([]); });
	it('Spule erst während des Drucks zugeordnet', () => { w.zuordnen('0-0', null); const j = los([[100, '0-0']]); w.zuordnen('0-0', a.id); j.stand('FINISH'); expect(rest(a.id)).toBe(900); });
	it('verpasster Start erscheint mit Hinweis', () => { w.druckStand({ task_id: 'x9', gcode_state: 'RUNNING', mc_percent: 30 }); expect(w.laufenderDruck()?.hinweis).toMatch(/verpasst/); });
	it('abgelehnter Auftrag verschwindet beim nächsten', () => { los([[100, '0-0']], ''); const j = los([[10, '0-0']]); j.stand('FINISH'); expect(w.drucke().length).toBe(1); expect(rest(a.id)).toBe(990); });
});
