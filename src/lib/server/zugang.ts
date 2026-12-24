/** Zugangsdaten des Druckers aus dem Formular prüfen und speichern. */
import { Fehler, text } from './eingabe.ts';
import { einstellung, setze } from './einstellungen.ts';
import { t } from '../sprache.ts';

/** false, wenn alles leer ist. Ein leerer Code heißt: den hinterlegten behalten. */
export function druckerSpeichern(f: FormData): boolean {
	const ip = text(f, 'ip'), sn = text(f, 'sn').toUpperCase(), code = text(f, 'code') || einstellung('drucker_code') || '';
	if (!ip && !sn && !text(f, 'code')) return false;
	if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(ip)) throw new Fehler(t('Die IP-Adresse des Druckers stimmt nicht.'));
	if (!/^[0-9A-Z]{10,20}$/.test(sn)) throw new Fehler(t('Die Seriennummer besteht aus etwa 15 Buchstaben und Ziffern.'));
	if (!/^[\x21-\x7e]{4,40}$/.test(code)) throw new Fehler(t('Der Zugangscode fehlt noch.'));
	setze('drucker_ip', ip); setze('drucker_sn', sn); setze('drucker_code', code);
	return true;
}
