import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EN } from '../src/lib/en.ts';
import { feld, region, t, waehrung } from '../src/lib/sprache.ts';
import { FAMILIEN } from '../src/lib/farbe.ts';
vi.stubEnv('SPULENWERK_DB', ':memory:');
const { ANNAHMEN } = await import('../src/lib/server/figuren.ts');
const { GRUND } = await import('../src/lib/server/pause.ts');
const { db } = await import('../src/lib/server/db.ts');
const { FARBEN } = await import('../src/lib/server/station.ts');

const alle = (o: string): string[] => fs.readdirSync(o, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? alle(`${o}/${e.name}`) : [`${o}/${e.name}`]));
/** Alle Texte im Code, dazu die, die erst zur Laufzeit übersetzt werden. */
const texte = new Set([
	...alle('src').filter((f) => /\.(svelte|ts)$/.test(f) && !/\/(en|sprache)\.ts$/.test(f)).flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)))),
	...FAMILIEN, ...FARBEN.map((f) => f.name), ...Object.values(GRUND), ...Object.values(ANNAHMEN).flatMap((a) => [a.name, a.einheit]),
	...(db.prepare('SELECT name FROM wartung').all() as { name: string }[]).map((w) => w.name)
]);
/** In beiden Sprachen gleich. */
const GLEICH = ['. AMS', 'Filament in g', 'Name', 'Sprache / Language', 'Bambu Studio:', 'OpenAI:', ' kg', 'Slot {0}', 'Live', 'Open Filament Database', 'Webhook (Home Assistant, Discord, n8n …)', 'Material', 'Sticker', 'Code', 'Orange', 'Pink', '{0}', 'Druck {0}: {1}', 'Pause', 'Station {0}', 'Firmware {0}'];
const platz = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join();
afterEach(() => { Object.assign(region, { sprache: 'de', waehrung: 'EUR' }); });

describe('Übersetzung', () => {
	it('ist vollständig', () => expect([...texte].filter((x) => !Object.hasOwn(EN, x) && !GLEICH.includes(x))).toEqual([]));
	it('hat nichts Überflüssiges', () => expect(Object.keys(EN).filter((x) => !texte.has(x))).toEqual([]));
	it('behält Platzhalter und Leerzeichen am Anfang', () => { for (const [a, b] of Object.entries(EN)) { expect(platz(b), a).toBe(platz(a)); expect(b.startsWith(' '), a).toBe(a.startsWith(' ')); } });
	it('setzt Werte ein und lässt Unbekanntes stehen', () => {
		expect(t('noch {0} Schichten', 5)).toBe('noch 5 Schichten');
		region.sprache = 'en'; expect(t('noch {0} Schichten', 5)).toBe('5 layers to go'); expect(t('Gibt es nicht')).toBe('Gibt es nicht'); expect(t('constructor')).toBe('constructor');
	});
	it('schreibt Zahlen und Währung passend', () => { expect(feld(1.5)).toBe('1,5'); region.sprache = 'en'; region.waehrung = 'GBP'; expect(feld(1.5)).toBe('1.5'); expect(waehrung()).toBe('£'); });
});
