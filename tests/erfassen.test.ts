import { describe, expect, it, vi } from 'vitest';
import { ean } from '../src/lib/ean.ts';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const { suche, lerne } = await import('../src/lib/server/barcode.ts');
const { ausChip, ausSlot } = await import('../src/lib/server/vorschlag.ts');
const { slotsMelden, slots } = await import('../src/lib/server/werkstatt.ts');
const { leseSlots } = await import('../src/lib/server/bambu.ts');

describe('Barcode', () => {
	it('prüft die Prüfziffer und führende Nullen', () => {
		expect(ean('6975337031024')).toBe('6975337031024');
		expect(ean(' 0036000291452')).toBe('36000291452'); expect(ean('036000291452')).toBe('36000291452');
		for (const x of ['6975337031025', '123', 'abc', '', '00000000']) expect(ean(x)).toBeNull();
	});
	it('kennt Bambu Jade White', () => expect(suche('6975337031024')).toMatchObject([{ brand: 'Bambu Lab', line: 'PLA Basic', color: 'Jade White', net_g: 1000 }]));
	it('lernt unbekannte Codes und Korrekturen', () => {
		expect(suche('4006381333931')).toEqual([]);
		const v = { brand: 'Noname', material: 'PLA', line: 'PLA', color: 'Rot', hexes: ['#FF0000'], net_g: 1000, tare_g: null, catalog_id: null };
		lerne('4006381333931', v); expect(suche('4006381333931')).toEqual([v]);
		lerne('4006381333931', { ...v, color: 'Dunkelrot' }); expect(suche('4006381333931')[0].color).toBe('Dunkelrot');
		lerne('quatsch', v); lerne('', v);
	});
});
describe('Chip', () => {
	it('findet die Farbe im Katalog', () => {
		expect(ausChip('PLA Basic', '#FFFFFF', 1000)).toMatchObject({ color: 'Jade White' });
		expect(ausChip('PLA Matte', '#DE4343', 1000)).toMatchObject({ line: 'PLA Matte', color: 'Scarlet Red' });
		expect(ausChip('Gibt es nicht', '#FFFFFF', null)).toBeNull(); expect(ausChip('PLA Matte', '', null)).toBeNull();
	});
	it('schlägt Slots mit Chip samt Rest vor', () => {
		const s = leseSlots({ ams: { tray_exist_bits: '3', ams: [{ id: '0', tray: [{ id: '0', tray_type: 'PLA', tray_sub_brands: 'PLA Matte', tray_color: 'DE4343FF', tray_uuid: 'C'.repeat(32), remain: 38, tray_weight: '1000' }, { id: '1', tray_type: 'PLA', tray_color: '161616FF', remain: -1 }, { id: '2' }] }] } })!;
		slotsMelden(s);
		expect(ausSlot('0-0')).toMatchObject({ prozent: 38, vorschlag: { color: 'Scarlet Red', net_g: 1000 } });
		expect(ausSlot('0-1')).toMatchObject({ prozent: null, vorschlag: null }); expect(ausSlot('0-2')).toBeNull(); expect(ausSlot('x')).toBeNull();
		slotsMelden([{ ...s[0], prozent: 30 }]); expect(slots()[0].prozent).toBe(30);
	});
});
