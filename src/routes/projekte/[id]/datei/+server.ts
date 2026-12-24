import { error } from '@sveltejs/kit';
import { download } from '#lib/server/dateien.ts';
import { projekt } from '#lib/server/projekte.ts';
import type { RequestHandler } from './$types';
import { t } from '#lib/sprache.ts';

export const GET: RequestHandler = ({ params }) => {
	const p = projekt(Number(params.id));
	const r = p ? download(p.hash, p.name) : null;
	if (!r) error(404, t('Diese Datei gibt es nicht mehr.'));
	return r;
};
