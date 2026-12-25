import { error, json } from '@sveltejs/kit';
import { fehlversuch, gesperrt } from '#lib/server/anmeldung.ts';
import { Fehler } from '#lib/server/eingabe.ts';
import { koppeln, stationJson } from '#lib/server/station.ts';
import { t } from '#lib/sprache.ts';
import type { RequestHandler } from './$types';

/** Als einzige Stationsadresse ohne Schlüssel erreichbar. */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const wer = `station:${getClientAddress()}`, warten = gesperrt(wer);
	if (warten) error(429, t('Zu viele Versuche. Warte {0} Sekunden.', warten));
	try {
		const b = await stationJson(request);
		return json({ schluessel: koppeln(String(b.code ?? ''), String(b.version ?? '')) });
	} catch (e) {
		if (!(e instanceof Fehler)) throw e;
		fehlversuch(wer);
		error(400, e.message);
	}
};
