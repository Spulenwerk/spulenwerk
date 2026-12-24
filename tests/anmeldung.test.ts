import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const a = await import('../src/lib/server/anmeldung.ts');
const { db, abzug } = await import('../src/lib/server/db.ts');
const { einstellung, regionSetzen, setze } = await import('../src/lib/server/einstellungen.ts');
const { druckerSpeichern } = await import('../src/lib/server/zugang.ts');
const { grund } = await import('../src/lib/server/drucker.ts');
const { region } = await import('../src/lib/sprache.ts');
const { zahl } = await import('../src/lib/server/eingabe.ts');

const kekse = () => { const m = new Map<string, string>(); return { get: (k: string) => m.get(k), set: (k: string, v: string) => void m.set(k, v), delete: (k: string) => void m.delete(k) } as unknown as Cookies; };
const form = (o: Record<string, string>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]); return f; };
beforeEach(() => { db.exec('DELETE FROM einstellungen; DELETE FROM sitzungen;'); region.sprache = 'de'; });

describe('Passwort', () => {
	it('wird nur als Prüfsumme gespeichert und erkannt', async () => {
		expect(a.eingerichtet()).toBe(false);
		await a.passwortSetzen('richtig gut', 'richtig gut'); setze('eingerichtet', '1');
		expect(a.eingerichtet()).toBe(true); expect(einstellung('passwort')).not.toContain('richtig');
		expect(await a.passwortStimmt('richtig gut')).toBe(true); expect(await a.passwortStimmt('falsch')).toBe(false); expect(await a.passwortStimmt('')).toBe(false);
	});
	it('verlangt Länge und Wiederholung', async () => {
		await expect(a.passwortSetzen('kurz', 'kurz')).rejects.toThrow('8 Zeichen'); await expect(a.passwortSetzen('lang genug', 'anders!!')).rejects.toThrow('nicht gleich');
		expect(await a.passwortStimmt('lang genug')).toBe(false);
	});
	it('bremst nach fünf Fehlversuchen, je Adresse', () => {
		for (let i = 0; i < 4; i++) a.fehlversuch('x', 0);
		expect(a.gesperrt('x', 0)).toBe(0); a.fehlversuch('x', 0); expect(a.gesperrt('x', 0)).toBe(30); a.fehlversuch('x', 0); expect(a.gesperrt('x', 0)).toBe(60);
		expect(a.gesperrt('y', 0)).toBe(0); expect(a.gesperrt('x', 61_000)).toBe(0); a.erfolg('x'); expect(a.gesperrt('x', 0)).toBe(0);
	});
});
describe('Sitzung', () => {
	it('gilt bis zum Abmelden und endet überall mit neuem Passwort', async () => {
		const c = kekse(), andere = kekse(); a.anmelden(c, false); a.anmelden(andere, false);
		expect(a.angemeldet(c, false)).toBe(true); expect(a.angemeldet(kekse(), false)).toBe(false);
		a.abmelden(c); expect(a.angemeldet(c, false)).toBe(false); expect(a.angemeldet(andere, false)).toBe(true);
		await a.passwortSetzen('neues Passwort', 'neues Passwort'); expect(a.angemeldet(andere, false)).toBe(false);
	});
	it('läuft nach 90 Tagen ohne Besuch ab', () => { const c = kekse(); a.anmelden(c, false); db.prepare('UPDATE sitzungen SET gesehen_at = ?').run(Date.now() - 91 * 86_400_000); expect(a.angemeldet(c, false)).toBe(false); });
	it('steht nicht im Klartext in der Datenbank', () => { const c = kekse(); a.anmelden(c, false); expect(JSON.stringify(db.prepare('SELECT * FROM sitzungen').all())).not.toContain(c.get('spulenwerk')); });
});
describe('Einstellungen', () => {
	it('prüft die Druckerdaten und behält einen hinterlegten Code', () => {
		expect(druckerSpeichern(form({}))).toBe(false);
		expect(() => druckerSpeichern(form({ ip: 'rtsp://x', sn: '01P00A000000000', code: '12345678' }))).toThrow('IP-Adresse');
		expect(() => druckerSpeichern(form({ ip: '10.0.0.5', sn: 'zu/kurz', code: '12345678' }))).toThrow('Seriennummer');
		expect(() => druckerSpeichern(form({ ip: '10.0.0.5', sn: '01P00A000000000' }))).toThrow('Zugangscode');
		expect(druckerSpeichern(form({ ip: '10.0.0.5', sn: '01p00a000000000', code: '12345678' }))).toBe(true);
		expect(druckerSpeichern(form({ ip: '10.0.0.6', sn: '01P00A000000000' }))).toBe(true); expect(einstellung('drucker_code')).toBe('12345678'); expect(einstellung('drucker_ip')).toBe('10.0.0.6');
	});
	it('gibt beim Sichern keine Geheimnisse heraus', async () => {
		await a.passwortSetzen('geheimgeheim', 'geheimgeheim'); for (const k of ['drucker_code', 'openai_key', 'meldung_url']) setze(k, 'GEHEIM'); setze('waehrung', 'USD');
		const s = JSON.stringify(abzug()); expect(s).not.toContain('GEHEIM'); expect(s).not.toContain('passwort'); expect(s).toContain('USD');
	});
	it('übernimmt nur gültige Regionen', () => { regionSetzen({ sprache: 'xx', zone: 'Mond/Krater', waehrung: 'XXX' }); expect(region).toEqual({ sprache: 'de', zone: 'Europe/Berlin', waehrung: 'EUR' }); });
	it('liest Zahlen je nach Sprache', () => { expect(zahl(form({ x: '1,5' }), 'x')).toBe(1.5); region.sprache = 'en'; expect(zahl(form({ x: '1,000' }), 'x')).toBe(1000); expect(zahl(form({ x: '1.5' }), 'x')).toBe(1.5); });
	it('erklärt Verbindungsfehler', () => { expect(grund(Object.assign(new Error('Connection refused: Not authorized'), { code: 5 }))).toContain('Zugangscode'); expect(grund(new Error('connect ETIMEDOUT'))).toContain('Ist er an'); });
});
