import { json } from '@sveltejs/kit';
import { stationStand } from '#lib/server/station.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => json(stationStand(url.origin));
