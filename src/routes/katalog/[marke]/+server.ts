import { error, json } from '@sveltejs/kit';
import { linien } from '#lib/server/katalog.ts';
import type { RequestHandler } from './$types';
import { t } from '#lib/sprache.ts';

export const GET: RequestHandler = ({ params }) => {
	const l = linien(params.marke);
	if (!l) error(404, t('Marke nicht im Katalog'));
	return json(l, { headers: { 'cache-control': 'max-age=3600' } });
};
