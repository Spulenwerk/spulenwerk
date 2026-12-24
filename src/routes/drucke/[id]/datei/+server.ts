import { error } from '@sveltejs/kit';
import { download } from '#lib/server/dateien.ts';
import { druckNr } from '#lib/server/werkstatt.ts';
import type { RequestHandler } from './$types';
import { t } from '#lib/sprache.ts';

export const GET: RequestHandler = ({ params }) => {
	const d = druckNr(Number(params.id));
	const r = d?.datei ? download(d.datei, d.name) : null;
	if (!r) error(404, t('Zu diesem Druck gibt es keine Datei.'));
	return r;
};
