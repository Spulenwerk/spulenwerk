import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const d = await import('../src/lib/server/db.ts');
const w = await import('../src/lib/server/werkstatt.ts');
const { pruefe, saetze } = await import('../src/lib/server/pruefung.ts');
const sl = await import('../src/lib/server/slices.ts');
const { findeVorlage, norm } = await import('../src/lib/server/druckdaten.ts');
const q = await import('../src/lib/server/schlange.ts');
const { projektAblegen } = await import('../src/lib/server/projekte.ts');
const { speichere } = await import('../src/lib/server/dateien.ts');
const { melden, pauseMelden } = await import('../src/lib/server/meldung.ts');
const { leseBelegung } = await import('../src/lib/server/bambu.ts');
const { setze } = await import('../src/lib/server/einstellungen.ts');

const neu = (o: object, g = 1000) => d.spule(d.anlegen({ catalog_id: null, brand: 'eSUN', material: 'PLA', line: 'PLA+', color: 'Schwarz', hexes: ['#000000'], net_g: 1000, tare_g: 140, location: '', price_cents: null, ...o }, { kind: 'gewogen', g })[0])!;
const stecke = (slot: string, id: number) => { w.slotsMelden([{ slot, leer: false, typ: 'PLA', farbe: '', uuid: null }]); w.zuordnen(slot, id); };
const gcode = (schichten = 41, pause = 21) => `; HEADER_BLOCK_START\n; model printing time: 1h 34m 53s; total estimated time: 1h 41m 55s\n; total layer number: ${schichten}\n; total filament weight [g] : 9.40,5.71\n; filament: 1,3\n; HEADER_BLOCK_END\n; filament_colour = #191919;#AD6C32;#E03097\n; filament_colour_type = 1;1;1\n; filament_type = PLA;PLA;PLA\n${Array.from({ length: schichten }, (_, i) => `M73 L${i + 1}\n${i + 1 === pause ? '; PAUSE_PRINTING\nM400 U1\n' : ''}G1 X1 Y1 E1\n`).join('')}`;
const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'spulenwerk-slice-'));
const lies = (t: string) => { fs.writeFileSync(path.join(ordner, 'x.gcode'), t); return sl.sliceLesen(path.join(ordner, 'x.gcode')); };

beforeEach(() => d.db.exec('DELETE FROM warteschlange; DELETE FROM projekte; DELETE FROM slices; DELETE FROM figuren; DELETE FROM prints; DELETE FROM slots; DELETE FROM spools; DELETE FROM einstellungen;'));

describe('Slice vom PC', () => {
	it('liest Eckdaten und ordnet Gramm dem richtigen Filament zu', async () => {
		expect((await lies(gcode())).p).toEqual({ schichten: 41, pausen: [21], min: 102, fil: [{ index: 0, typ: 'PLA', farbe: '#191919', g: 9.4 }, { index: 2, typ: 'PLA', farbe: '#E03097', g: 5.71 }] });
	});
	it('lehnt Müll ab', async () => {
		await expect(lies('hallo')).rejects.toThrow('kein geslicter');
		await expect(sl.sliceLesen(path.join(ordner, 'fehlt'))).rejects.toThrow('ließ sich nicht lesen');
	});
	it('meldet, was fehlt, und schlägt eine Spule vor', async () => {
		stecke('0-0', neu({}).id);
		const pink = neu({ brand: 'Noname', line: 'PLA', color: 'Pink', hexes: ['#FF7591'] }, 471);
		const { hash, p } = await lies(gcode());
		const m = sl.sliceMeldung(sl.sliceMerken(hash, 'NFC_Keychain', p));
		expect(m.titel).toBe('Vor dem Druck: Filament wechseln');
		expect(m.text).toContain('Nicht im AMS'); expect(m.text).toContain('Pause in Schicht 21.');
		stecke('0-1', pink.id);
		expect(sl.naechster()!.check).toMatchObject({ fehlt: 0, posten: [{ lage: 'passt' }, { lage: 'aehnlich', slot: '0-1' }] });
		w.druckBeginnt({ task_id: '9', subtask_name: 'x' });
		expect(sl.naechster()).toBeNull();
	});
});

describe('Check', () => {
	const b = (farbe: string, g: number | null, typ = 'PLA') => ({ typ, farbe, g });
	it('erkennt Schwarz trotz anderem Farbwert, zählt eine Spule nur einmal', () => {
		const s = neu({}, 12); stecke('0-2', s.id);
		const r = pruefe([b('#161616', 8)], w.slots(), d.alleSpulen());
		expect(r.posten[0]).toMatchObject({ lage: 'passt', slot: '0-2', rest: 12 });
		const zwei = pruefe([b('#161616', 8), b('#000000', 8)], w.slots(), d.alleSpulen());
		expect(zwei).toMatchObject({ fehlt: 0, knapp: 1 });
		expect(saetze(zwei)[0]).toBe('Slot 3 reicht nicht: Schwarz, eSUN PLA+ hat noch 12 g, gebraucht werden 8 g.');
	});
	it('achtet auf das Material', () => { stecke('0-0', neu({}).id); expect(pruefe([b('#000000', 5, 'PETG')], w.slots(), d.alleSpulen()).fehlt).toBe(1); });
	it('schlägt nur Spulen mit genug Rest vor, die nicht schon stecken', () => {
		stecke('0-0', neu({}).id); neu({ color: 'Rot', hexes: ['#C8102E'] }, 3); const gut = neu({ color: 'Rot', hexes: ['#C8102E'] }, 300);
		expect(pruefe([b('#C8102E', 20)], w.slots(), d.alleSpulen()).posten[0]).toMatchObject({ lage: 'fehlt', tipp: { code: gut.code } });
	});
});

describe('Druck ohne Cloud', () => {
	const xml = '<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="6115"/><filament id="1" type="PLA" color="#191919" used_g="8.62"/></plate></config>';
	const datei = (n = 41) => speichere(zipSync({ 'Metadata/slice_info.config': strToU8(xml), 'Metadata/plate_1.gcode': strToU8(gcode(n)) }));
	const druck = (nr: string, name: string, hash?: string) => { const id = w.druckBeginnt({ task_id: nr, subtask_name: name })!; w.druckStand({ task_id: nr, gcode_state: 'RUNNING', mc_percent: 1 }); if (hash) w.druckDatei(id, hash); return id; };
	it('findet dieselbe Datei trotz anderer Schreibweise', async () => {
		druck('1', 'NFC_Keychain', datei()); const id = druck('2', 'NFC keychain');
		expect(norm('NFC_Keychain.3mf')).toBe(norm('NFC keychain'));
		expect(await findeVorlage('NFC keychain', 41, 100, id)).toMatchObject({ pausen: [21], min: 102, fil: [{ g: 8.62 }] });
	});
	it('nimmt nichts, was nur ähnlich ist', async () => {
		druck('1', 'Dose', datei()); const id = druck('2', 'Dose');
		expect(await findeVorlage('Dose', 30, null, id)).toBeNull();
		expect(await findeVorlage('Dose', 41, 50, id)).toBeNull();
		expect(await findeVorlage('Vase', 41, null, id)).toBeNull();
	});
	it('nimmt auch ein hochgeladenes, geslictes Projekt', async () => {
		const buf = zipSync({ 'Metadata/slice_info.config': strToU8(xml), 'Metadata/plate_1.gcode': strToU8(gcode()) });
		projektAblegen({ datei: 'Dose.gcode.3mf', pfad: null, quelle: 'upload', buf });
		expect(await findeVorlage('dose', 41, 100, 0)).toMatchObject({ pausen: [21], fil: [{ g: 8.62 }] });
	});
	it('nutzt sonst das Slice vom PC', async () => {
		const { hash, p } = await lies(gcode()); sl.sliceMerken(hash, 'Vase', p);
		expect(await findeVorlage('vase', 41, null, 0)).toMatchObject({ datei: null, pausen: [21], fil: [{ g: 9.4 }, { g: 5.71 }] });
	});
	it('liest die Belegung aus der Statusmeldung', () => expect(leseBelegung([2, 0, 3, 65535, 256, 65024])).toEqual(['0-2', '0-0', '0-3', null, '1-0', 'ext']));
});

describe('Warteschlange', () => {
	const modell = (bemalt: boolean) => zipSync({
		'Metadata/project_settings.config': strToU8(JSON.stringify({ filament_colour: ['#000000', '#FFFFFF', '#E03097'], filament_type: ['PLA', 'PLA', 'PLA'] })),
		'Metadata/model_settings.config': strToU8('<metadata key="extruder" value="1"/><metadata key="extruder" value="2"/>'), '3D/Objects/o.model': strToU8(bemalt ? '<triangle paint_color="4"/>' : '<triangle/>')
	});
	it('zählt nur benutzte Farben, bei bemalten Modellen alle', () => { expect(q.leseFarben(modell(false))).toHaveLength(2); expect(q.leseFarben(modell(true))).toHaveLength(3); });
	it('kennt Gramm und Dauer, wenn das Projekt geslict ist', () => {
		const slice = '<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="600"/><filament id="1" type="PLA" color="#191919" used_g="8"/></plate><plate><metadata key="index" value="2"/><metadata key="prediction" value="600"/><filament id="1" type="PLA" color="#191919" used_g="3"/></plate></config>';
		q.einreihen(projektAblegen({ datei: 'Dose.gcode.3mf', pfad: null, quelle: 'upload', buf: zipSync({ 'Metadata/slice_info.config': strToU8(slice) }) }).id);
		expect(q.schlange()[0]).toMatchObject({ geslict: true, plan_min: 20, check: { posten: [{ farbe: '#191919', g: 11 }] } });
	});
	it('zeigt Druckbares zuerst und räumt Gedrucktes weg', () => {
		stecke('0-0', neu({}).id); stecke('0-1', neu({ color: 'Weiß', hexes: ['#FFFFFF'] }).id);
		const a = projektAblegen({ datei: 'Bunt.3mf', pfad: 'a', quelle: 'studio', buf: modell(true) }).id, b = projektAblegen({ datei: 'Vase_neu.3mf', pfad: 'b', quelle: 'studio', buf: modell(false) }).id;
		q.einreihen(a); q.einreihen(b); expect(q.einreihen(b)).toBe(false);
		expect(q.schlange().map((x) => [x.name, x.check.fehlt])).toEqual([['Vase_neu', 0], ['Bunt', 1]]);
		q.gedruckt('Vase neu'); expect(q.schlange()).toHaveLength(1);
	});
});

describe('Mitteilungen', () => {
	const pause = (art: 'kommt' | 'halt' | 'einlegen' | 'selbst') => ({ id: `1-2-${art}`, art, zeile: '', titel: 't', text: 'x' });
	const lauf = async (art: string) => {
		setze('meldung_url', 'http://x/geheim'); setze('meldung_art', art);
		const an: any[] = [], hole = (async (u: string, o: { body: string }) => { an.push({ u, ...JSON.parse(o.body) }); return new Response(''); }) as never;
		for (const x of [null, pause('kommt'), pause('einlegen'), pause('einlegen'), null, pause('selbst'), pause('halt'), null]) await pauseMelden(x, 'Vase', hole);
		return an;
	};
	it('meldet dem Webhook jede Pause einmal und ihr Ende', async () => expect((await lauf('webhook')).map((x) => x.art)).toEqual(['einlegen', 'weiter', 'halt', 'weiter']));
	it('schickt ntfy Thema und Titel getrennt, ohne das Ende', async () => { const l = await lauf('ntfy'); expect(l).toHaveLength(2); expect(l[0]).toMatchObject({ u: 'http://x/', topic: 'geheim', title: 't', message: 'x', priority: 4 }); });
	it('tut ohne Adresse nichts', async () => { const hole = vi.fn(); await melden({ art: 'test', titel: '', text: '', druck: '' }, hole as never); expect(hole).not.toHaveBeenCalled(); });
});
