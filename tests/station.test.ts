import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('SPULENWERK_DB', ':memory:');
const d = await import('../src/lib/server/db.ts');
const w = await import('../src/lib/server/werkstatt.ts');
const s = await import('../src/lib/server/station.ts');
const { setze, entferne } = await import('../src/lib/server/einstellungen.ts');
const { region } = await import('../src/lib/sprache.ts');
const { heimnetz } = await import('../src/lib/server/pfade.ts');

const neu = { catalog_id: null, brand: 'eSUN', material: 'PLA', line: 'PLA+', color: 'Lila', hexes: ['#6B3FA0'], net_g: 1000, tare_g: 140, location: '', price_cents: null };
const voll = (o = {}) => d.anlegen({ ...neu, ...o }, { kind: 'voll', g: 1000 })[0];
const fach = (slot: string) => s.stationStand().slots.find((x) => x.slot === slot)!.code;

beforeEach(() => {
	d.db.exec('DELETE FROM prints; DELETE FROM slots; DELETE FROM spools; DELETE FROM stationen;'); region.sprache = 'de'; s.kopplungZu();
	for (const x of ['0-0', '0-1', '0-2', '0-3']) d.db.prepare('INSERT INTO slots (slot) VALUES (?)').run(x);
});

describe('Stand', () => {
	it('zeigt Fächer, Rest und immer die externe Spule', () => {
		const c = voll(), id = d.spule(c)!.id;
		w.zuordnen('0-1', id); d.verbrauche(id, 200, '');
		const st = s.stationStand();
		expect(st.slots.map((x) => x.name)).toEqual(['Slot 1', 'Slot 2', 'Slot 3', 'Slot 4', 'Extern']);
		expect(fach('0-1')).toBe(c);
		expect(st.spulen[0]).toEqual({ code: c, farbe: 'Lila', sorte: 'eSUN PLA+', hexes: ['#6B3FA0'], rest: 800, net: 1000, ca: false });
	});
	it('nennt die Fächer bei mehreren AMS wie Bambu Studio', () => {
		for (const x of ['1-0', '1-3', '128-0']) d.db.prepare('INSERT INTO slots (slot) VALUES (?)').run(x);
		expect(s.stationStand().slots.map((x) => x.name)).toEqual(['A1', 'A2', 'A3', 'A4', 'B1', 'B4', 'HT 1', 'Extern']);
	});
	it('führt aufgebrauchte Spulen getrennt', () => {
		const c = voll(); d.archivieren(d.spule(c)!.id, true);
		expect(s.stationStand()).toMatchObject({ spulen: [], aufgebraucht: [c] });
	});
	it('bietet eigene Marken zuerst an, „Sonstige“ zuletzt', () => {
		voll({ brand: 'DeepLee' });
		expect(s.stationStand().katalog.marken).toEqual(['DeepLee', 'Bambu Lab', 'eSUN', 'Sonstige']);
	});
});

describe('Fach setzen', () => {
	it('setzt, räumt und schiebt die vorige Spule aufs Regal', () => {
		const a = voll(), b = voll({ color: 'Schwarz' });
		s.stationSlot({ code: a, slot: '0-2' });
		s.stationSlot({ code: b, slot: '0-2' });
		expect(fach('0-2')).toBe(b);
		expect(w.slotVon(d.spule(a)!.id)).toBeNull();
		s.stationSlot({ code: b, slot: null });
		expect(fach('0-2')).toBeNull();
	});
	it('kann die externe Spule setzen, auch beim ersten Mal', () => {
		const a = voll(); s.stationSlot({ code: a, slot: 'ext' });
		expect(fach('ext')).toBe(a);
	});
	it('lässt den Server gewinnen, wenn sich etwas geändert hat', () => {
		const a = voll(), b = voll();
		s.stationSlot({ code: a, slot: '0-0' });
		expect(() => s.stationSlot({ code: a, slot: '0-1', stand: null, fach_stand: null })).toThrow(s.Konflikt);
		expect(() => s.stationSlot({ code: b, slot: '0-0', stand: null, fach_stand: null })).toThrow(s.Konflikt);
		expect(fach('0-0')).toBe(a);
		s.stationSlot({ code: b, slot: '0-0', stand: null, fach_stand: a });
		expect(fach('0-0')).toBe(b);
	});
	it('nimmt eine doppelt gesendete Änderung hin', () => {
		const a = voll(), auftrag = { code: a, slot: '0-0', stand: null, fach_stand: null };
		s.stationSlot(auftrag); s.stationSlot(auftrag);
		expect(fach('0-0')).toBe(a);
	});
	it('lehnt Unbekanntes ab', () => {
		expect(() => s.stationSlot({ code: 'XXXX', slot: '0-0' })).toThrow(/Spule/);
		expect(() => s.stationSlot({ code: voll(), slot: '9-9' })).toThrow(/Fach/);
		const c = voll(); d.archivieren(d.spule(c)!.id, true);
		expect(() => s.stationSlot({ code: c, slot: '0-0' })).toThrow(/aufgebraucht/);
	});
});

describe('Neue Spule', () => {
	const wunsch = { marke: 'eSUN', material: 'PETG', farbe: 'Blau', hex: '#0a2ca5', net: 1000, prozent: 50 };
	it('legt grob an und übernimmt das Leergewicht der Marke', () => {
		voll();
		expect(d.spule(s.stationNeu(wunsch))).toMatchObject({ brand: 'eSUN', line: 'PETG', color: 'Blau', hexes: ['#0A2CA5'], rest: 500, basis: 'geschaetzt', tare_g: 140 });
		expect(d.spule(s.stationNeu({ ...wunsch, prozent: 100 }))).toMatchObject({ rest: 1000, basis: 'voll' });
	});
	it('legt bei wiederholter Anfrage nur eine an', () => {
		expect(s.stationNeu({ ...wunsch, anfrage: 'n1' })).toBe(s.stationNeu({ ...wunsch, anfrage: 'n1' }));
		expect(d.alleSpulen()).toHaveLength(1);
	});
	it.each([[{ marke: ' ' }, /Marke/], [{ material: 'Holz' }, /Material/], [{ hex: 'rot' }, /Farbe/], [{ net: 700 }, /1000/], [{ prozent: 140 }, /Füllstand/], [{ prozent: undefined }, /Füllstand/]])('lehnt %o ab', (o, f) =>
		expect(() => s.stationNeu({ ...wunsch, ...o })).toThrow(f));
});

it('nimmt nur echtes JSON an', async () => {
	const r = (body: string, typ?: string) => s.stationJson(new Request('http://x', { method: 'POST', body, headers: typ ? { 'content-type': typ } : {} }));
	await expect(r('{"a":1}', 'text/plain')).rejects.toThrow(/JSON/);
	await expect(r('[]', 'application/json')).rejects.toThrow(/JSON/);
	await expect(r('{"a":1}', 'application/json')).resolves.toEqual({ a: 1 });
});

describe('Sprache und Stickeradresse', () => {
	it('richtet sich nach den Einstellungen', () => {
		expect(s.stationStand('http://10.0.0.5:5180')).toMatchObject({ sprache: 'de', sticker: 'http://10.0.0.5:5180' });
		setze('adresse', 'https://spulen.example'); region.sprache = 'en';
		const st = s.stationStand('http://10.0.0.5:5180'); entferne('adresse');
		expect(st).toMatchObject({ sprache: 'en', sticker: 'https://spulen.example' });
		expect(st.slots.at(-1)!.name).toBe('External'); expect(st.katalog.farben[0].name).toBe('Black'); expect(st.katalog.marken.at(-1)).toBe('Other');
	});
	it('nennt nie localhost als Adresse', () => {
		expect(heimnetz(new URL('http://192.168.1.20:5180/x'))).toBe('http://192.168.1.20:5180');
		expect(heimnetz(new URL('http://localhost:5180/x'))).not.toContain('localhost');
	});
});

describe('Kopplung', () => {
	const kopf = (k: string) => `Bearer ${k}`;
	it('tauscht den Code einmal gegen einen Schlüssel und speichert nur die Prüfsumme', () => {
		const code = s.koppelcode(0); expect(code).toMatch(/^\d{6}$/);
		const k = s.koppeln(`${code.slice(0, 3)} ${code.slice(3)}`, '2.0.0', 1000);
		expect(k).toHaveLength(43); expect(JSON.stringify(d.db.prepare('SELECT * FROM stationen').all())).not.toContain(k);
		expect(s.stationErlaubt(kopf(k), null)).toBe(true); expect(() => s.koppeln(code, '', 1000)).toThrow(/gilt nicht mehr/);
	});
	it('läuft nach zehn Minuten ab und nach fünf falschen Versuchen', () => {
		const code = s.koppelcode(0); expect(s.kopplungOffen(599_999)).not.toBeNull(); expect(() => s.koppeln(code, '', 600_000)).toThrow(/gilt nicht mehr/);
		const neu = s.koppelcode(0), falsch = neu === '000000' ? '111111' : '000000';
		for (const f of [falsch, '', 'abc', falsch, falsch]) expect(() => s.koppeln(f, '', 1)).toThrow(/stimmt nicht/);
		expect(() => s.koppeln(neu, '', 1)).toThrow(/gilt nicht mehr/); expect(s.stationen()).toHaveLength(0);
	});
	it('lässt Fremde und entfernte Stationen nicht herein', () => {
		const k = s.koppeln(s.koppelcode(), '2.0.0');
		for (const x of [null, '', 'Bearer ', kopf('x'.repeat(43)), k, `Basic ${k}`, kopf(`${k}=`)]) expect(s.stationErlaubt(x, null)).toBe(false);
		expect(s.stationErlaubt(kopf(k), '2.0.1')).toBe(true); expect(s.stationen()[0].version).toBe('2.0.1');
		s.stationWeg(s.stationen()[0].id); expect(s.stationErlaubt(kopf(k), null)).toBe(false);
	});
	it('kommt nicht in die Sicherung zum Weitergeben', () => { s.koppeln(s.koppelcode()); expect(JSON.stringify(d.abzug())).not.toMatch(/stationen/); });
});
