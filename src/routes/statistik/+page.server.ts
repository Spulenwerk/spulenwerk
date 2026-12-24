import { alleSpulen } from '#lib/server/db.ts';
import { druckstunden, nachkaufen, statistik } from '#lib/server/verlauf.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ ...statistik(), stunden: druckstunden(), nachkaufen: nachkaufen(alleSpulen()) });
