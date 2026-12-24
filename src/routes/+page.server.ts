import { alleSpulen } from '#lib/server/db.ts';
import { laufenderDruck, offeneDrucke, slots } from '#lib/server/werkstatt.ts';
import { druckerStand, pause } from '#lib/server/drucker.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const alle = alleSpulen();
	return { spulen: alle.filter((s) => !s.archived_at), leer: alle.filter((s) => s.archived_at), slots: slots(), druck: laufenderDruck(), offen: offeneDrucke().length, stand: druckerStand(), pause: pause() };
};
