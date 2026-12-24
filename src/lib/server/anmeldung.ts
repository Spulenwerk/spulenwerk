/** Ein Passwort für die ganze Installation, Sitzungen per Cookie. Gespeichert werden nur Prüfsummen. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Cookies } from '@sveltejs/kit';
import { db } from './db.ts';
import { Fehler } from './eingabe.ts';
import { einstellung, setze } from './einstellungen.ts';
import { t } from '../sprache.ts';

const TAGE = 90, TAG = 86_400_000, KEKS = 'spulenwerk';
/** Nur für den Betrieb hinter einem eigenen Schutz, zum Beispiel einem Proxy mit Anmeldung. */
export const OHNE = process.env.SPULENWERK_OHNE_ANMELDUNG === '1';
export const eingerichtet = () => einstellung('eingerichtet') === '1' && (OHNE || !!einstellung('passwort'));

const ableiten = promisify(scrypt) as (p: string, salz: Buffer, n: number) => Promise<Buffer>;
export async function passwortSetzen(p: string, nochmal: string) {
	if (p.length < 8) throw new Fehler(t('Das Passwort braucht mindestens 8 Zeichen.'));
	if (p.length > 200) throw new Fehler(t('Das Passwort ist zu lang.'));
	if (p !== nochmal) throw new Fehler(t('Die beiden Passwörter sind nicht gleich.'));
	const salz = randomBytes(16);
	setze('passwort', `${salz.toString('hex')}:${(await ableiten(p, salz, 64)).toString('hex')}`);
	db.prepare('DELETE FROM sitzungen').run();
}
export async function passwortStimmt(p: string): Promise<boolean> {
	const [salz, soll] = (einstellung('passwort') ?? '').split(':').map((x) => Buffer.from(x, 'hex'));
	if (!salz?.length || !soll?.length || p.length > 200) return false;
	return timingSafeEqual(await ableiten(p, salz, 64), soll);
}

// Ab dem fünften Fehlversuch je Adresse wird gewartet, jedes Mal doppelt so lange, höchstens 15 Minuten.
const versuche = new Map<string, { n: number; bis: number }>();
export function gesperrt(wer: string, jetzt = Date.now()): number {
	return Math.max(0, Math.ceil(((versuche.get(wer)?.bis ?? 0) - jetzt) / 1000));
}
export function fehlversuch(wer: string, jetzt = Date.now()) {
	if (versuche.size > 1000) for (const [k, v] of versuche) if (v.bis < jetzt) versuche.delete(k);
	const n = (versuche.get(wer)?.n ?? 0) + 1;
	versuche.set(wer, { n, bis: n < 5 ? 0 : jetzt + Math.min(900, 30 * 2 ** (n - 5)) * 1000 });
}
export const erfolg = (wer: string) => void versuche.delete(wer);

const summe = (s: string) => createHash('sha256').update(s).digest('hex');
export function anmelden(cookies: Cookies, sicher: boolean) {
	const s = randomBytes(32).toString('base64url'), jetzt = Date.now();
	db.prepare('DELETE FROM sitzungen WHERE gesehen_at < ?').run(jetzt - TAGE * TAG);
	db.prepare('INSERT INTO sitzungen (hash, created_at, gesehen_at) VALUES (?, ?, ?)').run(summe(s), jetzt, jetzt);
	cookies.set(KEKS, s, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, maxAge: TAGE * 86_400 });
}
export function angemeldet(cookies: Cookies, sicher: boolean): boolean {
	const s = cookies.get(KEKS);
	if (!s) return false;
	const z = db.prepare('SELECT gesehen_at FROM sitzungen WHERE hash = ?').get(summe(s)) as { gesehen_at: number } | undefined, jetzt = Date.now();
	if (!z || jetzt - z.gesehen_at > TAGE * TAG) return false;
	// Einmal am Tag verlängern, damit niemand mitten im Benutzen rausfliegt.
	if (jetzt - z.gesehen_at > TAG) {
		db.prepare('UPDATE sitzungen SET gesehen_at = ? WHERE hash = ?').run(jetzt, summe(s));
		cookies.set(KEKS, s, { path: '/', httpOnly: true, sameSite: 'lax', secure: sicher, maxAge: TAGE * 86_400 });
	}
	return true;
}
export function abmelden(cookies: Cookies) {
	const s = cookies.get(KEKS);
	if (s) db.prepare('DELETE FROM sitzungen WHERE hash = ?').run(summe(s));
	cookies.delete(KEKS, { path: '/' });
}
