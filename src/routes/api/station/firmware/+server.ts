import { error } from '@sveltejs/kit';
import { firmwareDatei } from '#lib/server/station.ts';
import { t } from '#lib/sprache.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const b = firmwareDatei();
	if (!b) error(404, t('Dieser Fassung liegt keine Firmware bei.'));
	return new Response(new Uint8Array(b), { headers: { 'content-type': 'application/octet-stream', 'content-length': String(b.length) } });
};
