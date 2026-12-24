import { json } from '@sveltejs/kit';
import { abzug } from '#lib/server/db.ts';

export const GET = () =>
	json(abzug(), { headers: { 'content-disposition': `attachment; filename="spulenwerk-${new Date().toISOString().slice(0, 10)}.json"` } });
