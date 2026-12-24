import { error } from '@sveltejs/kit';
import { projektBild } from '#lib/server/projekte.ts';
import type { RequestHandler } from './$types';
import { t } from '#lib/sprache.ts';

export const GET: RequestHandler = ({ params }) => {
	const b = projektBild(Number(params.id));
	if (!b) error(404, t('Kein Bild'));
	return new Response(new Uint8Array(b), { headers: { 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=300' } });
};
