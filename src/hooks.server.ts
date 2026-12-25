import { error, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { angemeldet, eingerichtet, OHNE } from '#lib/server/anmeldung.ts';
import { verbinde } from '#lib/server/drucker.ts';
import { spracheRaten } from '#lib/server/einstellungen.ts';
import { ffmpegSuchen } from '#lib/server/kamera.ts';
import { lizenzenNachlesen } from '#lib/server/projekte.ts';
import { stationErlaubt } from '#lib/server/station.ts';
import { studioBeobachten } from '#lib/server/studio.ts';
import { region, t } from '#lib/sprache.ts';

export const init: ServerInit = async () => { await ffmpegSuchen(); verbinde(); studioBeobachten(); void lizenzenNachlesen(); };

export const handle: Handle = async ({ event, resolve }) => {
	const pfad = event.url.pathname;
	if (pfad === '/gesund') return resolve(event);
	// Die Spulenstation meldet sich mit ihrem eigenen Schlüssel, nie mit dem Passwort. Er öffnet nur diese Adressen.
	if (pfad === '/api/station' || pfad.startsWith('/api/station/')) {
		const h = event.request.headers;
		if (!eingerichtet()) error(503, t('Richte Spulenwerk zuerst im Browser ein.'));
		if (pfad !== '/api/station/koppeln' && !stationErlaubt(h.get('authorization'), h.get('x-station-version'))) error(401, t('Diese Station ist nicht gekoppelt.'));
		return resolve(event);
	}
	if (!eingerichtet()) {
		spracheRaten(event.request.headers.get('accept-language'));
		if (pfad !== '/einrichtung') redirect(303, '/einrichtung');
	} else if (pfad === '/einrichtung') redirect(303, '/');
	else {
		event.locals.innen = OHNE || angemeldet(event.cookies, event.url.protocol === 'https:');
		if (!event.locals.innen && pfad !== '/anmelden') {
			const seite = event.isDataRequest || event.request.headers.get('accept')?.includes('text/html') || event.request.method === 'POST';
			if (!seite) error(401, t('Nicht angemeldet.'));
			redirect(303, `/anmelden${pfad === '/' ? '' : `?weiter=${encodeURIComponent(pfad)}`}`);
		}
	}
	const r = await resolve(event, { transformPageChunk: ({ html }) => html.replace('%sprache%', region.sprache) });
	r.headers.set('x-frame-options', 'DENY');
	r.headers.set('x-content-type-options', 'nosniff');
	r.headers.set('referrer-policy', 'same-origin');
	return r;
};
