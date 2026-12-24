/** Mitteilung aufs Handy, wenn der Drucker anhält oder fertig ist: über ntfy oder an einen Webhook (Home Assistant, Discord, n8n …). */
import type { Pause } from './pause.ts';
import { einstellung } from './einstellungen.ts';
import { t } from '../sprache.ts';

export type Meldung = { art: 'einlegen' | 'halt' | 'weiter' | 'fertig' | 'abgebrochen' | 'test'; titel: string; text: string; druck: string };
export async function melden(m: Meldung, hole: typeof fetch = fetch) {
	const url = einstellung('meldung_url');
	if (!url) return;
	const ntfy = einstellung('meldung_art') === 'ntfy';
	// Kopfzeilen vertragen nur ASCII, deshalb reicht ntfy den Titel als JSON an die Hauptadresse weiter.
	const u = new URL(url), thema = u.pathname.split('/').filter(Boolean).pop() ?? '';
	const ziel = ntfy ? u.href.replace(/\/[^/]*\/?$/, '/') : url;
	const inhalt = ntfy ? { topic: thema, title: m.titel, message: m.text || m.druck, priority: m.art === 'halt' || m.art === 'einlegen' ? 4 : 3 } : { ...m, content: [m.titel, m.text].filter(Boolean).join('\n') };
	const r = await hole(ziel, { method: 'POST', body: JSON.stringify(inhalt), headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15_000) });
	if (!r.ok) throw new Error(`HTTP ${r.status}`);
}
// Nie die Adresse loggen, sie ist bei ntfy und Webhooks zugleich der Schlüssel.
const leise = (m: Meldung, hole?: typeof fetch) => melden(m, hole).catch((e) => console.error(t('Mitteilung:'), e instanceof Error ? e.message.replace(/https?:\S+/g, '[Adresse]') : t('Fehler')));

let gemeldet = '';
export async function pauseMelden(p: Pause | null, druck: string, hole?: typeof fetch) {
	const id = p && (p.art === 'einlegen' || p.art === 'halt') ? p.id : '';
	if (id === gemeldet) return;
	const war = gemeldet;
	gemeldet = id;
	if (id) await leise({ art: p!.art as 'einlegen' | 'halt', titel: p!.titel, text: p!.text, druck }, hole);
	// „Weiter“ hilft nur Automationen, aufs Handy muss es nicht.
	else if (war && einstellung('meldung_art') !== 'ntfy') await leise({ art: 'weiter', titel: t('Druck läuft weiter'), text: '', druck }, hole);
}
export const endeMelden = (ende: 'fertig' | 'abgebrochen', druck: string, hole?: typeof fetch) => leise({ art: ende, titel: ende === 'fertig' ? t('Druck ist fertig') : t('Druck abgebrochen'), text: druck, druck }, hole);
