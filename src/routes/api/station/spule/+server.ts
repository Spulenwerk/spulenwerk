import { error, json } from '@sveltejs/kit';
import { Fehler } from '#lib/server/eingabe.ts';
import { stationJson, stationNeu, stationStand } from '#lib/server/station.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, url }) => {
	let code: string;
	try {
		code = stationNeu(await stationJson(request));
	} catch (e) {
		if (e instanceof Fehler) error(400, e.message);
		throw e;
	}
	return json({ code, stand: stationStand(url.origin) });
};
