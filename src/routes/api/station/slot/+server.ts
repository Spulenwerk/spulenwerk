import { error, json } from '@sveltejs/kit';
import { Fehler } from '#lib/server/eingabe.ts';
import { Konflikt, stationJson, stationSlot, stationStand } from '#lib/server/station.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, url }) => {
	try {
		stationSlot(await stationJson(request));
	} catch (e) {
		if (e instanceof Konflikt) error(409, e.message);
		if (e instanceof Fehler) error(400, e.message);
		throw e;
	}
	return json({ stand: stationStand(url.origin) });
};
