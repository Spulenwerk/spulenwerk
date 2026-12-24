import { json } from '@sveltejs/kit';
import { suche } from '#lib/server/barcode.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => json(suche(params.code), { headers: { 'cache-control': 'no-store' } });
